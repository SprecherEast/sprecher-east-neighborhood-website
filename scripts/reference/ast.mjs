/**
 * Small helpers over the TypeScript syntax tree, shared by the source facts (#1461): which files
 * count as source, the value of an object property, and the string values a type can take.
 */
import ts from 'typescript'

import { ENTRY_FILE_NAMES } from '../architecture/vocabulary.mjs'
import { rootPrefix } from '../content-types/functions.mjs'

const BINDING_ENTRY_NAMES = ENTRY_FILE_NAMES.filter((name) => name !== 'index')

export const isTestFile = (file) =>
  /\.(test|spec|contract)\.[cm]?[jt]sx?$/.test(file) || file.includes('/testing/')

export const isSource = (file, root) =>
  file.startsWith(`${rootPrefix(root)}src/`) && !isTestFile(file) && !file.endsWith('.d.ts')

/**
 * Where a value is bound for the whole site: Payload's config and an area's entry files, which
 * bind its adapter and the hooks and tasks that use it (decision 0026). The names are the
 * architecture model's own, without `index.ts`, the contract, which binds nothing. A path may
 * use either kind of separator.
 */
const ENTRY_FILE = new RegExp(`^src/modules/[^/]+/(${BINDING_ENTRY_NAMES.join('|')})\\.ts$`)
export const isEntryFile = (file) => {
  const path = file.replaceAll('\\', '/')
  return path === 'src/payload.config.ts' || ENTRY_FILE.test(path)
}

export const propertyName = (property) =>
  ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name)
    ? property.name.text
    : undefined

/** The properties of an object literal that carry a value: `a: 1`, `a` and `a() {}`. */
export const valueProperties = (node) =>
  node.properties.filter(
    (p) =>
      ts.isPropertyAssignment(p) ||
      ts.isShorthandPropertyAssignment(p) ||
      ts.isMethodDeclaration(p),
  )

export const property = (node, name) => valueProperties(node).find((p) => propertyName(p) === name)

/** An expression without the `as const`, `satisfies` or parentheses around it. */
export const unwrapped = (node) =>
  ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)
    ? unwrapped(node.expression)
    : node

/** A symbol, or what it imports or re-exports. */
export const aliasedSymbol = (checker, symbol) =>
  symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol

/** The symbol a name stands for, through the imports and re-exports that lead to it. */
export const targetSymbol = (checker, node) =>
  aliasedSymbol(checker, checker.getSymbolAtLocation(node))

/**
 * A property of an object literal, or of a constant object it spreads (`{ ...common, data }`, with
 * `const common = { collection, overrideAccess: false }`), found through imports: the last one
 * written wins, as it does when the code runs.
 */
export function spreadProperty(checker, node, name) {
  for (const p of [...node.properties].reverse()) {
    if (!ts.isSpreadAssignment(p)) {
      if (propertyName(p) === name && valueProperties(node).includes(p)) return p
      continue
    }
    const target = ts.isIdentifier(p.expression) ? targetSymbol(checker, p.expression) : null
    const holder = target?.valueDeclaration
    const value = holder && ts.isVariableDeclaration(holder) && holder.initializer
    const object = value && unwrapped(value)
    const found = object && ts.isObjectLiteralExpression(object)
    if (found) {
      const inner = spreadProperty(checker, object, name)
      if (inner) return inner
    }
  }
  return undefined
}

/** The expression that holds a property's value: `a: expr` and the shorthand `a` both have one. */
export const valueOf = (p) => (ts.isShorthandPropertyAssignment(p) ? p.name : p.initializer)

export const relativeTo = (root, file) => file.slice(rootPrefix(root).length)

/** The string values an expression can have, from its type: `'a'`, or `'a' | 'b'`. */
export function literalValues(checker, expression) {
  const type = checker.getTypeAtLocation(expression)
  return unionValues(type)
}

/** The same for the value of a property: a shorthand `slug` has the type of the constant it names. */
export function propertyValues(checker, p) {
  if (!ts.isShorthandPropertyAssignment(p)) return literalValues(checker, valueOf(p))
  const symbol = checker.getShorthandAssignmentValueSymbol(p)
  return symbol ? unionValues(checker.getTypeOfSymbolAtLocation(symbol, p.name)) : []
}

export function unionValues(type) {
  const parts = type.isUnion() ? type.types : [type]
  return parts.every((part) => part.isStringLiteral()) ? parts.map((part) => part.value) : []
}

export const walkAll = (node, visit) => {
  visit(node)
  ts.forEachChild(node, (child) => walkAll(child, visit))
}

/** A function written as a declaration, an arrow or a function expression: not a method. */
export const isPlainFunction = (node) =>
  ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)

/** A function with code of its own: a plain function or a method. */
export const isFunctionLike = (node) => isPlainFunction(node) || ts.isMethodDeclaration(node)

/**
 * Whether string values could stand for any collection: more than one, and at least half of the
 * known ones (a type that is every collection's slug says nothing about one).
 */
export const isBroad = (values, knownSlugs) =>
  knownSlugs.size > 0 && values.length > 1 && values.length >= knownSlugs.size / 2

/** The known collections among the values a call's argument can have, unless they are broad. */
export const knownSlugsIn = (values, knownSlugs) =>
  isBroad(values, knownSlugs) ? [] : values.filter((value) => knownSlugs.has(value))

/** The function a node is written in, or its file. */
export function enclosingFunction(node) {
  let scope = node.parent
  while (scope && !ts.isFunctionLike(scope) && !ts.isSourceFile(scope)) scope = scope.parent
  return scope
}

/** The functions an object literal writes as its members, in the objects it holds too. */
export function memberFunctions(object, found = new Set()) {
  for (const p of object.properties) {
    const value = ts.isPropertyAssignment(p) ? unwrapped(p.initializer) : p
    if (isFunctionLike(value)) found.add(value)
    else if (ts.isObjectLiteralExpression(value)) memberFunctions(value, found)
  }
  return found
}

/** The node a value ends up as: past the parentheses, `as` and `satisfies` around it. */
function wrapped(node) {
  let outer = node
  while (outer.parent && unwrapped(outer.parent) === node) outer = outer.parent
  return outer
}

/**
 * The store a member is written in: the outermost object literal it is a member of, through the
 * objects it nests in (`desk: { publish() {…} }`); nothing when it is not a member of one.
 */
export function storeOf(member) {
  let store
  let property = member
  while (property && ts.isObjectLiteralExpression(property.parent)) {
    if (!property.parent.properties.includes(property)) break
    store = property.parent
    const outer = wrapped(store)
    const holder = outer.parent
    property = ts.isPropertyAssignment(holder) && holder.initializer === outer ? holder : undefined
  }
  return store
}

const mentionsThis = (node) => {
  let found = false
  walkAll(node, (child) => {
    if (child.kind === ts.SyntaxKind.ThisKeyword) found = true
  })
  return found
}

/** The code of each member of an object literal, the functions its members name included. */
export function memberCode(checker, object, found = []) {
  for (const p of object.properties) {
    const value = ts.isPropertyAssignment(p) ? unwrapped(p.initializer) : undefined
    if (value && ts.isObjectLiteralExpression(value)) memberCode(checker, value, found)
    else found.push(functionOf(p, checker) ?? (ts.isMethodDeclaration(p) ? p : (value ?? p)))
  }
  return found
}

/** Whether a declaration is a `const` with a plain name, not exported: its uses are all in its block. */
function isLocalConst(declaration) {
  const list = declaration.parent
  const statement = list?.parent
  const exported =
    statement &&
    ts.isVariableStatement(statement) &&
    (statement.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
  return (
    ts.isVariableDeclaration(declaration) &&
    ts.isIdentifier(declaration.name) &&
    Boolean(list.flags & ts.NodeFlags.Const) &&
    !exported
  )
}

/** The names in the code around a `const` that stand for it (by symbol), its declaration left out. */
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

/** Whether a node is what `fn` returns: in one of its own `return`s, or its arrow body. */
function returnedBy(fn, node) {
  const outer = wrapped(node)
  const parent = outer.parent
  if (ts.isArrowFunction(parent)) return parent === fn && parent.body === outer
  return ts.isReturnStatement(parent) && enclosingFunction(parent) === fn
}

/** Whether a name stands for a function written in `fn` itself: a declaration or a `const` arrow. */
function namesOwnFunction(checker, fn, symbol) {
  const declarations = symbol?.declarations ?? []
  if (declarations.length !== 1) return false
  const [declaration] = declarations
  if (enclosingFunction(declaration) !== fn) return false
  if (ts.isFunctionDeclaration(declaration)) return !mentionsThis(declaration)
  const value = isLocalConst(declaration) && declaration.initializer
  const held = value && unwrapped(value)
  return Boolean(held) && (ts.isArrowFunction(held) || ts.isFunctionExpression(held))
    ? !mentionsThis(held)
    : false
}

/**
 * Whether each member of an object literal is a function written there (an arrow, a function
 * expression or a method) or a name for a function written in `fn` itself, under a name of its own
 * that is not `then`, holding no `this`; an object of such members counts as one too.
 */
function onlyOwnFunctions(checker, fn, object) {
  return object.properties.every((p) => {
    const named = ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)
    // A spread, getter or setter is not on the list
    if (!named && !ts.isMethodDeclaration(p)) return false
    const name = propertyName(p)
    if (name === undefined || name === 'then') return false
    if (ts.isMethodDeclaration(p)) return !mentionsThis(p)
    if (ts.isShorthandPropertyAssignment(p)) {
      return namesOwnFunction(checker, fn, checker.getShorthandAssignmentValueSymbol(p))
    }
    const value = unwrapped(p.initializer)
    if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) return !mentionsThis(value)
    if (ts.isObjectLiteralExpression(value)) return onlyOwnFunctions(checker, fn, value)
    return (
      ts.isIdentifier(value) && namesOwnFunction(checker, fn, checker.getSymbolAtLocation(value))
    )
  })
}

/**
 * Whether a port call on one member of this store can run no other member written in it: a
 * whitelist, so anything it does not name means no. The store is an object literal a function
 * returns (written in its `return` or as its arrow body, or held by a `const` of that function,
 * found by symbol, that is only returned by it), and every member is a function written there or a
 * name for a function written in that same function (`onlyOwnFunctions`): no getter or setter, no
 * spread or computed name, no member named `then` (which `await` would run), and no `this`. Then a
 * function written in the store runs only where its member is called, so the ones a port call does
 * not name can be left out; a function a member names is written in the factory and walked with it.
 */
export function narrowableStore(checker, store) {
  const fn = enclosingFunction(store)
  if (!fn || ts.isSourceFile(fn) || !onlyOwnFunctions(checker, fn, store)) return false
  if (returnedBy(fn, store)) return true
  const holder = wrapped(store).parent
  if (!ts.isVariableDeclaration(holder) || unwrapped(holder.initializer) !== store) return false
  if (!isLocalConst(holder) || enclosingFunction(holder) !== fn) return false
  const uses = referencesTo(checker, holder)
  return uses.length > 0 && uses.every((name) => returnedBy(fn, name))
}

/** Like `walkAll`, but not into the nodes of `skipped` (and so not into anything inside them). */
export const walkExcept = (node, visit, skipped) => {
  visit(node)
  ts.forEachChild(node, (child) => {
    if (!skipped.has(child)) walkExcept(child, visit, skipped)
  })
}

/**
 * The function a declaration is, or the function a `const` or an object's property holds; nothing
 * for anything else. With `checker`, a value that names a function is followed to it too:
 * `run: helper`, the shorthand `{ helper }` or `const run = helper`.
 */
export function functionOf(declaration, checker, seen = new Set()) {
  if (ts.isFunctionDeclaration(declaration)) return declaration
  if (seen.has(declaration)) return undefined
  seen.add(declaration)
  if (checker && ts.isShorthandPropertyAssignment(declaration)) {
    const symbol = checker.getShorthandAssignmentValueSymbol(declaration)
    return functionOfSymbol(checker, aliasedSymbol(checker, symbol), seen)
  }
  const holds = ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration)
  const value = holds && declaration.initializer ? unwrapped(declaration.initializer) : undefined
  if (value && isPlainFunction(value)) return value
  return checker && value && ts.isIdentifier(value)
    ? namedFunction(checker, value, seen)
    : undefined
}

const functionOfSymbol = (checker, symbol, seen) =>
  (symbol?.declarations ?? []).map((d) => functionOf(d, checker, seen)).find(Boolean)

/** The function a name stands for: a function declaration, or a `const` that holds one. */
const namedFunction = (checker, name, seen = new Set()) =>
  checker ? functionOfSymbol(checker, targetSymbol(checker, name), seen) : undefined
