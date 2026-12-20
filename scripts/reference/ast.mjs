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
    const symbol = ts.isIdentifier(p.expression) ? checker.getSymbolAtLocation(p.expression) : null
    const target =
      symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol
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
 * The functions a function returns as they are written: an arrow's body that is one, or the value
 * of a `return` in its own code (not in a function written inside it).
 */
export function returnedFunctions(fn) {
  const body = fn.body && unwrapped(fn.body)
  if (!body) return []
  if (!ts.isBlock(body)) return isPlainFunction(body) ? [body] : []
  const found = []
  const look = (node) => {
    if (ts.isReturnStatement(node) && node.expression) {
      const value = unwrapped(node.expression)
      if (isPlainFunction(value)) found.push(value)
    }
    if (!isFunctionLike(node)) ts.forEachChild(node, look)
  }
  ts.forEachChild(body, look)
  return found
}

/**
 * Whether string values could stand for any collection: more than one, and at least half of the
 * known ones (a type that is every collection's slug says nothing about one).
 */
export const isBroad = (values, knownSlugs) =>
  knownSlugs.size > 0 && values.length > 1 && values.length >= knownSlugs.size / 2

/** The known collections among the values a call's argument can have, unless they are broad. */
export const knownSlugsIn = (values, knownSlugs) =>
  isBroad(values, knownSlugs) ? [] : values.filter((value) => knownSlugs.has(value))

/** A nested function runs with the code around it when it is passed to a call, or called at once. */
function runsHere(fn) {
  let written = fn
  while (ts.isParenthesizedExpression(written.parent)) written = written.parent
  const call = written.parent
  const calls = ts.isCallExpression(call) || ts.isNewExpression(call)
  return calls && (call.expression === written || (call.arguments ?? []).includes(written))
}

/**
 * Every node of a function's code that runs when it is called: it does not go into a function
 * written inside it unless that one is passed to a call (a callback) or called at once. One it
 * keeps in an object or a `const` runs only where it is called; one it returns runs where the
 * result of a call to it is called (`returnedFunctions`).
 */
export const walkCode = (node, visit, top = node) => {
  visit(node)
  ts.forEachChild(node, (child) => {
    if (child !== top && isFunctionLike(child) && !runsHere(child)) return
    walkCode(child, visit, top)
  })
}

/**
 * The function a declaration is, or the function a `const` or an object's property holds; nothing
 * for anything else.
 */
export function functionOf(declaration) {
  if (ts.isFunctionDeclaration(declaration)) return declaration
  const holds = ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration)
  const value = holds ? declaration.initializer : undefined
  return value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) ? value : undefined
}
