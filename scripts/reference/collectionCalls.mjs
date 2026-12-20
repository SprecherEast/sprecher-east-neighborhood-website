/** The functions named `name` in a file: a declaration, or a `const` holding an arrow or function. */
function namedFunctions(sourceFile, name) {
  const found = []
  walkAll(sourceFile, (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found.push(node)
    const holds =
      ts.isVariableDeclaration(node) &&
      node.name.text === name &&
      node.initializer &&
      isPlainFunction(node.initializer)
    if (holds) found.push(node.initializer)
  })
  return found
}

/**
 * The collections a tool or task reaches through Payload's Local API (#1461), found by following
 * the calls from its handler in the source, with each operation and whether access is checked.
 */
import path from 'node:path'
import ts from 'typescript'

import { commentAround } from './callComments.mjs'
import {
  functionOf,
  isBroad,
  isFunctionLike,
  isPlainFunction,
  isSource,
  knownSlugsIn,
  literalValues,
  property,
  propertyValues,
  relativeTo,
  returnedMethods,
  returnedValues,
  spreadProperty,
  targetSymbol,
  unwrapped,
  valueOf,
  walkAll,
  walkExcept,
} from './ast.mjs'
import { implementationFinder, isPortMember, portName } from './implementations.mjs'
import { injectedFunctions } from './injectedFunctions.mjs'

const OPERATIONS = {
  find: 'read',
  findByID: 'read',
  findOne: 'read',
  count: 'read',
  findVersions: 'read',
  findVersionByID: 'read',
  findGlobal: 'read',
  findGlobalVersions: 'read',
  create: 'create',
  duplicate: 'create',
  update: 'update',
  updateOne: 'update',
  updateMany: 'update',
  updateGlobal: 'update',
  restoreVersion: 'update',
  delete: 'delete',
  deleteOne: 'delete',
  deleteMany: 'delete',
}

/** The calls it counts, for the pages to list. */
export const COUNTED_CALLS = Object.keys(OPERATIONS)

/** A call on a global names it with `slug`; every other call names a collection with `collection`. */
const GLOBAL_CALLS = new Set(['findGlobal', 'findGlobalVersions', 'updateGlobal'])

/** `payload.find(…)` or `req.payload.db.deleteMany(…)`: the method name and whether it is on `db`. */
function payloadMethod(call) {
  const callee = call.expression
  if (!ts.isPropertyAccessExpression(callee) || !(callee.name.text in OPERATIONS)) return undefined
  const owner = callee.expression
  const onDb = ts.isPropertyAccessExpression(owner) && owner.name.text === 'db'
  const base = onDb ? owner.expression : owner
  const isPayload =
    (ts.isIdentifier(base) && base.text === 'payload') ||
    (ts.isPropertyAccessExpression(base) && base.name.text === 'payload')
  return isPayload ? { method: callee.name.text, onDb } : undefined
}

/**
 * Whether a Local API call checks access. Payload's Local API skips the check unless the call says
 * `overrideAccess: false`; `payload.db` never checks it.
 */
function accessOf(checker, argument, onDb) {
  if (onDb) return 'bypassed'
  const flag = spreadProperty(checker, argument, 'overrideAccess')
  if (!flag) return 'bypassed'
  const value = valueOf(flag)
  if (value.kind === ts.SyntaxKind.FalseKeyword) return 'checked'
  return value.kind === ts.SyntaxKind.TrueKeyword ? 'bypassed' : 'depends on a value'
}

/** The functions in `entryFile` that start a tool or task: its `handler`, picked by `name` when given. */
function entryHandlers(checker, sourceFile, name) {
  const holders = []
  walkAll(sourceFile, (node) => {
    if (ts.isObjectLiteralExpression(node) && property(node, 'handler')) holders.push(node)
  })
  const named = holders.filter((node) =>
    ['name', 'slug'].some((key) => {
      const p = property(node, key)
      return p && propertyValues(checker, p).includes(name)
    }),
  )
  return (name && named.length > 0 ? named : holders).map((node) => {
    const handler = property(node, 'handler')
    return ts.isMethodDeclaration(handler) ? handler : valueOf(handler)
  })
}

/** The known collections an argument stands for: a named constant, or a parameter bound above. */
function argumentSlugs({ checker, knownSlugs }, argument, bindings) {
  if (ts.isIdentifier(argument) && bindings.has(argument.text)) return bindings.get(argument.text)
  if (!ts.isIdentifier(argument) && !ts.isPropertyAccessExpression(argument)) return []
  return knownSlugsIn(literalValues(checker, argument), knownSlugs)
}

/**
 * The collections an argument binds a parameter of the function it is passed to: those it stands
 * for, or a quoted name (`deleteExpiredRows('passkey-challenges', …)`), which only says something
 * once the function's own calls show what it does with it.
 */
function parameterSlugs(context, argument, bindings) {
  if (!argument) return []
  const quoted = ts.isStringLiteralLike(argument) && context.knownSlugs.has(argument.text)
  return quoted ? [argument.text] : argumentSlugs(context, argument, bindings)
}

/** The parameters of a function a call goes to, bound to the collections the call passes in. */
function bindParameters(context, declaration, call, bindings) {
  const fn = functionOf(declaration, context.checker) ?? declaration
  const bound = new Map()
  for (const [i, parameter] of (fn?.parameters ?? []).entries()) {
    const slugs = parameterSlugs(context, call.arguments[i], bindings)
    if (slugs.length > 0 && ts.isIdentifier(parameter.name)) bound.set(parameter.name.text, slugs)
  }
  return bound
}

/** The collections found so far, with each one's operations and the reasons for a bypass. */
function createNotes() {
  const found = new Map()
  const ports = new Map()
  /** A port whose implementation the source does not show: listed, so the page never hides it. */
  const notFollowed = (port, file) => ports.set(`${port} ${file}`, { port, file })
  const note = (collection, label, why) => {
    const entryFor = found.get(collection) ?? { operations: new Set(), why: [] }
    if (label) entryFor.operations.add(label)
    if (why && !entryFor.why.some((w) => w.text === why.text && w.operation === why.operation)) {
      entryFor.why.push(why)
    }
    found.set(collection, entryFor)
  }
  const result = () =>
    [...found]
      .map(([collection, { operations, why }]) => ({
        collection,
        operations: [...operations].sort(),
        why: why.sort(
          (a, b) => a.operation.localeCompare(b.operation) || a.text.localeCompare(b.text),
        ),
      }))
      .sort((a, b) => a.collection.localeCompare(b.collection))
      .concat(
        [...ports.values()]
          .sort((a, b) => a.port.localeCompare(b.port) || a.file.localeCompare(b.file))
          .map((entry) => ({ ...entry, operations: [], why: [] })),
      )
  return { note, notFollowed, result }
}

/** The declarations in `src/` of the function a call goes to, through an import. */
function calledDeclarations(checker, root, call) {
  const callee = call.expression
  const target = targetSymbol(checker, ts.isPropertyAccessExpression(callee) ? callee.name : callee)
  return (target?.declarations ?? []).filter((declaration) =>
    isSource(declaration.getSourceFile().fileName, root),
  )
}

/** The expression a value ends up in: past the parentheses, `as` and `await` around it. */
function outermost(node) {
  const wraps = (parent) =>
    ts.isParenthesizedExpression(parent) ||
    ts.isAsExpression(parent) ||
    ts.isSatisfiesExpression(parent) ||
    ts.isNonNullExpression(parent) ||
    ts.isAwaitExpression(parent)
  let outer = node
  while (outer.parent && wraps(outer.parent)) outer = outer.parent
  return outer
}

/** The names in the code around a `const` that stand for it, its declaration left out. */
function referencesTo(checker, declaration) {
  const symbol = checker.getSymbolAtLocation(declaration.name)
  let scope = declaration.parent
  while (scope && !ts.isBlock(scope) && !ts.isSourceFile(scope)) scope = scope.parent
  const found = []
  walkAll(scope, (node) => {
    const names = ts.isIdentifier(node) && node !== declaration.name
    if (names && checker.getSymbolAtLocation(node) === symbol) found.push(node)
  })
  return found
}

/** Whether a function returns what a call gives (`=> make(req)`, `return await make(req)`). */
const returnsCall = (fn, call) =>
  returnedValues(fn).some((value) => {
    const inner = ts.isAwaitExpression(value) ? unwrapped(value.expression) : value
    return inner === call
  })

/**
 * Whether a value is used only through its type, so a method of the object it is runs only where
 * it is called and the checker finds that call: a member called on it (`make(req).run()`, the
 * member found in the source), passed to a function of the source (whose own calls on it are
 * found the same way), or a `const` used only so. Any other use (taken apart, passed elsewhere,
 * looked up by a computed key, returned, kept, or not used at all) is not.
 */
function usedThroughType(context, value) {
  const { checker, root } = context
  const node = outermost(value)
  const parent = node.parent
  if (ts.isPropertyAccessExpression(parent) && parent.expression === node) {
    const call = parent.parent
    const called = ts.isCallExpression(call) && call.expression === parent
    return called
      ? calledDeclarations(checker, root, call).length > 0
      : usedThroughType(context, parent)
  }
  if (ts.isCallExpression(parent) && parent.arguments.includes(node)) {
    return calledDeclarations(checker, root, parent).length > 0
  }
  if (ts.isVariableDeclaration(parent) && parent.initializer === node) {
    const names = ts.isIdentifier(parent.name) ? referencesTo(checker, parent) : []
    return names.length > 0 && names.every((name) => usedThroughType(context, name))
  }
  return false
}

/**
 * The collections a tool or task reaches through Payload's Local API (`find`, `create`, `update`,
 * `delete`, also on `payload.db`), with each operation and whether access is checked. It starts
 * at the `handler` of the object in `entryFile` named `name`, and follows the functions the
 * handler calls, in any file of `src/`: not the whole file. With `hook`, it starts at the
 * function of that name in `entryFile` instead (a schedule hook, which has no `handler`). With
 * `configFile`, the functions that file passes to a function of `entryFile` are followed too. Only calls whose `collection` is a
 * known string count. A call to anything else (a helper) counts when it is given a named
 * constant whose value is one of `knownSlugs`; no operation is known for it. `why` holds the doc
 * comment of the function around a call that says `overrideAccess: true`. A function the config
 * passes in any other way is not followed, and neither are the hooks a write sets off. Sorted by collection.
 * A call on a port whose implementation is not in the source adds an entry with `port` and `file`
 * in place of `collection`, after the collections, so a page names it rather than leaving it out.
 */
export function findCollectionCalls(
  program,
  root,
  entryFile,
  { name, hook, configFile, knownSlugs = new Set() } = {},
) {
  const checker = program.getTypeChecker()
  const entry = program.getSourceFile(path.join(root, entryFile))
  if (!entry) return []
  const context = { checker, knownSlugs, root }
  const { note, notFollowed, result } = createNotes()
  const seen = new Map()
  const implementations = implementationFinder(program, root, knownSlugs)
  // A call on a port's type goes to the code that implements it, bound as its factory's calls
  // bind it. A port member nothing in the source implements is named, unless it is optional: then
  // nothing in the source gives it, so the call runs nothing there
  const follow = (call, bindings, returnsThroughType) => {
    const onlyCalledMethods = returnsThroughType || usedThroughType(context, call)
    for (const declaration of calledDeclarations(checker, root, call)) {
      const found = implementations(declaration)
      const unseen = found.length === 0 && !declaration.questionToken && !payloadMethod(call)
      if (isPortMember(declaration) && unseen) {
        notFollowed(portName(declaration), relativeTo(root, declaration.getSourceFile().fileName))
      }
      for (const { code, bindings: bound } of found) {
        const own = bindParameters(context, code, call, bindings)
        visit(code, new Map([...bound, ...own]), onlyCalledMethods)
      }
      visit(declaration, bindParameters(context, declaration, call, bindings), onlyCalledMethods)
    }
  }
  // A function passed to a call by name runs there: one written outside the code being walked is
  // followed (one inside it is walked with it already)
  const followPassed = (call, walked) => {
    for (const argument of call.arguments) {
      const value = unwrapped(argument)
      const named = ts.isPropertyAccessExpression(value) ? value.name : value
      if (!ts.isIdentifier(named)) continue
      for (const declaration of targetSymbol(checker, named)?.declarations ?? []) {
        const fn = functionOf(declaration, checker)
        if (!fn || !isSource(fn.getSourceFile().fileName, root)) continue
        const sameFile = fn.getSourceFile() === walked.getSourceFile()
        if (!(sameFile && fn.pos >= walked.pos && fn.end <= walked.end)) visit(fn)
      }
    }
  }
  const onPayloadCall = (call, payload, bindings) => {
    const argument = call.arguments[0]
    const key = GLOBAL_CALLS.has(payload.method) ? 'slug' : 'collection'
    const collection = spreadProperty(checker, argument, key)
    const access = accessOf(checker, argument, payload.onDb)
    const operation = OPERATIONS[payload.method]
    const text = access === 'bypassed' ? commentAround(call) : ''
    const named = collection && ts.isIdentifier(valueOf(collection)) ? valueOf(collection).text : ''
    const values = bindings.get(named) ?? (collection ? propertyValues(checker, collection) : [])
    // A call that takes any collection (the type is all of them) says nothing about one
    const broad = !bindings.has(named) && isBroad(values, knownSlugs)
    for (const slug of broad ? [] : values) {
      note(slug, `${operation} (access ${access})`, text ? { operation, text } : undefined)
    }
  }
  const onCall = (call, bindings, walked, onlyCalledMethods) => {
    const payload = payloadMethod(call)
    if (payload && call.arguments[0] && ts.isObjectLiteralExpression(call.arguments[0])) {
      onPayloadCall(call, payload, bindings)
    } else if (!payload) {
      for (const argument of call.arguments) {
        for (const value of argumentSlugs(context, argument, bindings)) note(value)
      }
    }
    // What the walked function returns is used as its caller uses that function's result
    const returned = onlyCalledMethods && isFunctionLike(walked) && returnsCall(walked, call)
    follow(call, bindings, returned)
    followPassed(call, walked)
  }
  /**
   * Walks all of a function's code, the functions written inside it included. With
   * `onlyCalledMethods`, the methods of the object it returns are left out: its caller uses the
   * result only through its type, so each runs where it is called and is followed there.
   */
  function visit(node, bindings = new Map(), onlyCalledMethods = false) {
    const key = JSON.stringify([onlyCalledMethods, ...bindings])
    const keys = seen.get(node) ?? new Set()
    if (keys.has(key)) return
    seen.set(node, keys.add(key))
    // A `const` or property holding a function, or naming one, runs that function's own code
    const code = functionOf(node, checker) ?? node
    const skipped = onlyCalledMethods && isFunctionLike(code) ? returnedMethods(code) : new Set()
    const onNode = (child) => {
      if (ts.isCallExpression(child)) onCall(child, bindings, code, onlyCalledMethods)
    }
    walkExcept(code, onNode, skipped)
  }
  const starts = hook
    ? namedFunctions(entry, hook)
    : [
        ...entryHandlers(checker, entry, name),
        ...(configFile ? injectedFunctions(program, root, entryFile, configFile) : []),
      ]
  for (const start of starts) visit(start)
  return result()
}

/** ` (create, read)` after a collection name, or says no operation is shown for it. */
export const operationsSuffix = (operations) =>
  operations.length > 0 ? ` (${operations.join(', ')})` : ' (operation not shown)'
