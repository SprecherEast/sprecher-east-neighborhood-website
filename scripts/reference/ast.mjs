/**
 * Small helpers over the TypeScript syntax tree, shared by the source facts (#1461): which files
 * count as source, the value of an object property, and the string values a type can take.
 */
import ts from 'typescript'

import { rootPrefix } from '../content-types/functions.mjs'

export const isTestFile = (file) =>
  /\.(test|spec|contract)\.[cm]?[jt]sx?$/.test(file) || file.includes('/testing/')

export const isSource = (file, root) =>
  file.startsWith(`${rootPrefix(root)}src/`) && !isTestFile(file) && !file.endsWith('.d.ts')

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

/** The values a function returns: an arrow's body, or each `return` in its own code. */
function returnedValues(fn) {
  const body = fn.body && unwrapped(fn.body)
  if (!body) return []
  if (!ts.isBlock(body)) return [body]
  const found = []
  const look = (node) => {
    if (ts.isReturnStatement(node) && node.expression) found.push(unwrapped(node.expression))
    if (!isFunctionLike(node)) ts.forEachChild(node, look)
  }
  ts.forEachChild(body, look)
  return found
}

/** The object literal a returned value is: written there, or a `const` of the function it names. */
function returnedObject(fn, value) {
  if (ts.isObjectLiteralExpression(value)) return value
  if (!ts.isIdentifier(value)) return undefined
  let object
  walkAll(fn.body, (node) => {
    const holds = ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)
    const initial = holds && node.name.text === value.text && node.initializer
    if (initial && ts.isObjectLiteralExpression(unwrapped(initial))) object = unwrapped(initial)
  })
  return object
}

/** The functions an object literal holds as its members, in the objects it holds too. */
function memberFunctions(object, found = new Set()) {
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
export function isLocalConst(declaration) {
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

/** The names in the code around a `const` that stand for it, its declaration left out. */
export function referencesTo(checker, declaration) {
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

/** Whether a local `const` is only ever returned: `return store`, or an arrow's body `=> store`. */
function onlyReturned(checker, declaration) {
  if (!isLocalConst(declaration)) return false
  return referencesTo(checker, declaration).every((name) => {
    const parent = wrapped(name).parent
    const returned = ts.isReturnStatement(parent) && parent.expression
    return Boolean(returned) || (ts.isArrowFunction(parent) && parent.body === wrapped(name))
  })
}

/**
 * Whether running one member of a store can run only that member's own code and what it calls:
 * every member has a name of its own (no spread, no computed name), nothing in the store or in
 * the functions its members name says `this`, and the store itself is only returned (written in a
 * `return` or an arrow's body, or held by a `const` that is only returned), so no member can reach
 * it as a value, copy, look up or bind another member, or hand the store on. Anything else, or
 * what this can't tell, is not.
 */
export function selfContained(checker, store) {
  const named = (object) =>
    object.properties.every(
      (p) =>
        (ts.isPropertyAssignment(p) ||
          ts.isShorthandPropertyAssignment(p) ||
          ts.isMethodDeclaration(p)) &&
        propertyName(p) !== undefined &&
        (!ts.isPropertyAssignment(p) ||
          !ts.isObjectLiteralExpression(unwrapped(p.initializer)) ||
          named(unwrapped(p.initializer))),
    )
  if (!named(store) || mentionsThis(store)) return false
  if (memberCode(checker, store).some((code) => mentionsThis(code))) return false
  const outer = wrapped(store)
  const parent = outer.parent
  if (ts.isReturnStatement(parent)) return true
  if (ts.isArrowFunction(parent) && parent.body === outer) return true
  return ts.isVariableDeclaration(parent) && parent.initializer === outer
    ? onlyReturned(checker, parent)
    : false
}

/**
 * The members of the objects a function returns that its caller never calls, to leave out of its
 * walk: a caller that only calls `called` directly runs only those, and a member of a
 * self-contained store can't reach the others. Nothing is left out when any returned object is not
 * self-contained. A member the caller calls is walked with the function, so the function's own
 * arguments and locals stay bound in it.
 */
export function uncalledMembers(checker, fn, called) {
  const skipped = new Set()
  for (const value of returnedValues(fn)) {
    const object = returnedObject(fn, value)
    if (!object) continue
    if (!selfContained(checker, object)) return new Set()
    for (const p of object.properties) {
      if (called.has(propertyName(p))) continue
      const member = ts.isPropertyAssignment(p) ? unwrapped(p.initializer) : p
      if (isFunctionLike(member)) skipped.add(member)
      else if (ts.isObjectLiteralExpression(member)) memberFunctions(member, skipped)
    }
  }
  return skipped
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
