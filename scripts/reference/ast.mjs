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
export function returnedValues(fn) {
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

/**
 * The methods of the object a function returns (`return { read() {…}, publish: async () => … }`,
 * an arrow's object body, the objects it holds, or a `const` object it returns by name): a store's
 * or a flow's methods. Where the caller uses the result only through its type, each runs only
 * where it is called, which the checker finds, so the walk of the function leaves them out.
 */
export function returnedMethods(fn) {
  const found = new Set()
  for (const value of returnedValues(fn)) {
    const object = returnedObject(fn, value)
    if (object) memberFunctions(object, found)
  }
  return found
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
