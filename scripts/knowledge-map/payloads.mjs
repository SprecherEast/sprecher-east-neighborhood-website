/**
 * What an endpoint takes and gives back (#1463), read from its source: the request body's keys
 * (destructured from `request.json()`, read with `.get('…')` from a form or the query string, or
 * the keys of the zod object that parses it, followed one import away), the parameters of a server
 * action, the keys of the object it answers with (`Response.json({ … })`), and the answer's declared
 * type. Pure: the files are read through `read(file)`, which returns '' for a file it has not.
 */
import ts from 'typescript'

/** A field row the graph keeps (`makeNode`), `where` the part of the exchange it belongs to. */
const field = (name, type, where, required = true) => ({
  name,
  type,
  required,
  detail: '',
  notes: [where],
})

const ZOD_TYPES = {
  string: 'text',
  email: 'text',
  url: 'text',
  uuid: 'text',
  number: 'number',
  int: 'number',
  boolean: 'yes/no',
  date: 'date',
  array: 'list',
  enum: 'choice',
  literal: 'choice',
  object: 'object',
  strictObject: 'object',
}
const ZOD_OBJECT = new Set(['object', 'strictObject', 'looseObject'])
const TS_TYPES = { string: 'text', number: 'number', boolean: 'yes/no', Date: 'date' }

const parse = (text) => ts.createSourceFile('x.ts', text, ts.ScriptTarget.Latest, true)

/** Every node under `root`, depth first. */
function walk(root, visit) {
  const go = (node) => {
    visit(node)
    ts.forEachChild(node, go)
  }
  go(root)
}

/** The kind of value an expression gives, in the words the map uses. */
function literalType(node) {
  if (!node) return 'value'
  if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) return 'text'
  if (ts.isNumericLiteral(node)) return 'number'
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword)
    return 'yes/no'
  if (ts.isArrayLiteralExpression(node)) return 'list'
  if (ts.isObjectLiteralExpression(node)) return 'object'
  return 'value'
}

/** The zod chain an expression starts with (`z.string().min(1)` → 'string'), and whether it is optional. */
function zodType(node) {
  let base = ''
  let optional = false
  let at = node
  while (at && ts.isCallExpression(at) && ts.isPropertyAccessExpression(at.expression)) {
    const name = at.expression.name.text
    if (['optional', 'nullish', 'default'].includes(name)) optional = true
    if (ts.isIdentifier(at.expression.expression) && at.expression.expression.text === 'z')
      base = name
    at = at.expression.expression
  }
  return { type: ZOD_TYPES[base] ?? (base ? base : 'value'), optional }
}

/** The keys of a zod object literal (`z.object({ … })`), as request fields. */
function zodFields(call, where) {
  const shape = call.arguments[0]
  if (!shape || !ts.isObjectLiteralExpression(shape)) return []
  return shape.properties.flatMap((p) => {
    if (ts.isShorthandPropertyAssignment(p)) return [field(p.name.text, 'value', where)]
    if (!ts.isPropertyAssignment(p) || !p.name || !('text' in p.name)) return []
    const { type, optional } = zodType(p.initializer)
    return [field(p.name.text, type, where, !optional)]
  })
}

const isZodObject = (node) =>
  ts.isCallExpression(node) &&
  ts.isPropertyAccessExpression(node.expression) &&
  ts.isIdentifier(node.expression.expression) &&
  node.expression.expression.text === 'z' &&
  ZOD_OBJECT.has(node.expression.name.text)

/** The zod object a file declares under `name` (`const name = z.object({ … })`). */
function declaredSchema(source, name) {
  let found = null
  walk(source, (node) => {
    if (found || !ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name)) return
    if (node.name.text !== name || !node.initializer) return
    let at = node.initializer
    // a schema refined after it is made (`z.object({…}).refine(…)`) is still that object
    while (
      ts.isCallExpression(at) &&
      !isZodObject(at) &&
      ts.isPropertyAccessExpression(at.expression)
    )
      at = at.expression.expression
    if (isZodObject(at)) found = at
  })
  return found
}

/** The file an import names, from the file that imports it (`@/` is `src/`). */
function importedFile(from, specifier, read) {
  const base = specifier.startsWith('@/')
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith('.')
      ? [...from.split('/').slice(0, -1), specifier].join('/')
      : ''
  if (!base) return ''
  const clean = base.split('/').reduce((out, part) => {
    if (part === '..') out.pop()
    else if (part !== '.') out.push(part)
    return out
  }, [])
  const stem = clean.join('/')
  return [`${stem}.ts`, `${stem}.tsx`, `${stem}/index.ts`].find((file) => read(file) !== '') ?? ''
}

/** The zod object `name` stands for in `file`: declared there, or imported one step away. */
function schemaNamed(source, file, name, read) {
  const own = declaredSchema(source, name)
  if (own) return own
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause?.namedBindings) continue
    const bindings = statement.importClause.namedBindings
    if (!ts.isNamedImports(bindings)) continue
    const match = bindings.elements.find((e) => e.name.text === name)
    if (!match) continue
    const target = importedFile(file, statement.moduleSpecifier.text, read)
    if (target) return declaredSchema(parse(read(target)), (match.propertyName ?? match.name).text)
  }
  return null
}

/** The function `name` declares in the file, or the whole file when it has none by that name. */
function scopeOf(source, name) {
  let found = null
  walk(source, (node) => {
    if (found || !name) return
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found = node
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name)
      if (node.initializer && ts.isFunctionLike(node.initializer)) found = node.initializer
  })
  return found ?? source
}

/** A declared type in plain words: a known keyword, else its text, shortened. */
function typeWords(node) {
  if (!node) return 'value'
  const text = node.getText().replace(/\s+/g, ' ')
  const inner = text.match(/^Promise<(.*)>$/)?.[1] ?? text
  return TS_TYPES[inner] ?? (inner.length > 60 ? `${inner.slice(0, 57)}…` : inner)
}

/**
 * `{ fields, answers }` for the endpoint in `file` (its function `name`, for a server action or a
 * named handler): `fields` the request's keys and the answer's keys, `answers` the declared type
 * of what it gives back ('' when not declared).
 */
export function readPayload(file, name, read) {
  const text = read(file)
  if (!text) return { fields: [], answers: '' }
  const source = parse(text)
  const scope = scopeOf(source, name)
  const out = []
  if (scope !== source && scope.parameters)
    for (const p of scope.parameters) {
      if (!ts.isIdentifier(p.name) || p.type?.getText() === 'unknown') continue
      if (p.type && ts.isTypeLiteralNode(p.type)) {
        for (const m of p.type.members)
          if (m.name && 'text' in m.name)
            out.push(field(m.name.text, typeWords(m.type), 'request', !m.questionToken))
      } else out.push(field(p.name.text, typeWords(p.type), 'request', !p.questionToken))
    }
  walk(scope, (node) => {
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return
    const callee = node.expression
    const method = callee.name.text
    const target = callee.expression.getText()
    const first = node.arguments[0]
    if (
      method === 'json' &&
      /^(Next)?Response$/.test(target) &&
      first &&
      ts.isObjectLiteralExpression(first)
    )
      for (const p of first.properties) {
        if (!p.name || !('text' in p.name)) continue
        const value = ts.isPropertyAssignment(p) ? p.initializer : undefined
        out.push(field(p.name.text, literalType(value), 'response'))
      }
    if (
      method === 'get' &&
      first &&
      ts.isStringLiteral(first) &&
      /(formData|form|searchParams|params)$/i.test(target)
    )
      out.push(field(first.text, 'text', /searchParams|params/i.test(target) ? 'query' : 'form'))
    if ((method === 'safeParse' || method === 'parse') && ts.isIdentifier(callee.expression)) {
      const schema = schemaNamed(source, file, callee.expression.text, read)
      if (schema) out.push(...zodFields(schema, 'request'))
    }
    if (isZodObject(node)) out.push(...zodFields(node, 'request'))
  })
  walk(scope, (node) => {
    // `const { a, b } = await request.json()`
    if (!ts.isVariableDeclaration(node) || !ts.isObjectBindingPattern(node.name)) return
    const init =
      node.initializer && ts.isAwaitExpression(node.initializer)
        ? node.initializer.expression
        : null
    if (!init || !ts.isCallExpression(init) || !init.expression.getText().endsWith('.json')) return
    for (const element of node.name.elements)
      if (ts.isIdentifier(element.name))
        out.push(field((element.propertyName ?? element.name).getText(), 'value', 'request'))
  })
  const seen = new Set()
  const fields = out.filter((f) => {
    const key = `${f.notes[0]}|${f.name}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const declared = scope !== source && scope.type ? typeWords(scope.type) : ''
  return { fields, answers: declared === 'void' ? '' : declared }
}
