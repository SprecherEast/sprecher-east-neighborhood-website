/**
 * Where the source talks to Payload by text (decision 0026 3.3, step 4, #1696): each call of a Payload
 * operation, with the content types it names, and each object shaped as Local API arguments. The
 * rules L2, L8 and D3 are judged on these facts (`findings.mjs`). Given a compiler program, the
 * content types are read from the type of the call's `collection` (or a global's `slug`), so a
 * variable or a type parameter counts by what it can hold; without one, only a written name counts.
 * Pure: the files and a way to read them are given.
 */
import ts from 'typescript'

import { FACT, PAYLOAD_OPERATIONS, PAYLOAD_SUBSYSTEMS } from '../architecture/model.mjs'
import { scannedSourceFiles } from './sourceImports.mjs'

const OPERATIONS = new Set(PAYLOAD_OPERATIONS)
const SUBSYSTEMS = new Set(PAYLOAD_SUBSYSTEMS)

/** `payload` itself, or a `.payload` property (`req.payload`). */
const isPayload = (node) =>
  (ts.isIdentifier(node) && node.text === 'payload') ||
  (ts.isPropertyAccessExpression(node) && node.name.text === 'payload')

/** `payload.find`, `req.payload.db.updateOne` and their kind as text, or null for any other callee. */
function operationOf(callee) {
  if (!ts.isPropertyAccessExpression(callee)) return null
  const name = callee.name.text
  const owner = callee.expression
  if (isPayload(owner) && OPERATIONS.has(name)) return `payload.${name}`
  if (
    ts.isPropertyAccessExpression(owner) &&
    SUBSYSTEMS.has(owner.name.text) &&
    isPayload(owner.expression)
  )
    return `payload.${owner.name.text}.${name}`
  return null
}

const propertyNamed = (object, names) =>
  object.properties.find((p) => p.name && ts.isIdentifier(p.name) && names.includes(p.name.text))

/** Local API arguments: `overrideAccess`, or a `collection` together with a `where`. */
const isQueryArguments = (object) =>
  Boolean(propertyNamed(object, ['overrideAccess'])) ||
  (Boolean(propertyNamed(object, ['collection'])) && Boolean(propertyNamed(object, ['where'])))

/** The string literals a type can hold: its members, or its constraint's for a type parameter. */
function literalsOf(checker, type) {
  const settled = checker.getBaseConstraintOfType(type) ?? type
  const parts = settled.isUnion() ? settled.types : [settled]
  return parts.every((part) => part.isStringLiteral()) ? parts.map((part) => part.value) : []
}

/**
 * The content types a call's first argument names, in a stable order. With the checker, from the type
 * of the argument's `collection` (or a global's `slug`), however the argument is built: a literal, a
 * spread, a variable or the result of a call. Without it, only a name written in an object literal.
 */
function slugsOf(call, operation, checker) {
  const [argument] = call.arguments
  if (!argument) return []
  const key = /Global/.test(operation) ? 'slug' : 'collection'
  if (checker) {
    const property = checker.getTypeAtLocation(argument).getProperty(key)
    if (!property) return []
    const type = checker.getTypeOfSymbolAtLocation(property, argument)
    return [...new Set(literalsOf(checker, type))].sort()
  }
  if (!ts.isObjectLiteralExpression(argument)) return []
  const property = propertyNamed(argument, [key])
  const value = property && ts.isPropertyAssignment(property) ? property.initializer : null
  return value && ts.isStringLiteralLike(value) ? [value.text] : []
}

function usesIn(file, source, checker) {
  const uses = []
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const operation = operationOf(node.expression)
      if (operation)
        uses.push({
          file,
          line: lineOf(node),
          kind: FACT.payloadCall,
          operation,
          slugs: slugsOf(node, operation, checker),
        })
    } else if (ts.isObjectLiteralExpression(node) && isQueryArguments(node)) {
      uses.push({ file, line: lineOf(node), kind: FACT.payloadQuery })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return uses
}

/**
 * `[{ file, line, kind, operation?, slugs? }]` for every source file the scan counts, by file and line.
 * `kind` is `payload-call` (with `operation` and `slugs`) or `payload-query`. `program` and `root`
 * (the absolute folder the program's file names start with) are optional.
 */
export function readPayloadUses({ files, read, ignored, program, root }) {
  const checker = program?.getTypeChecker()
  return scannedSourceFiles({ files, read, ignored }).flatMap((file) => {
    const fromProgram = program?.getSourceFile(`${root}/${file}`)
    const source =
      fromProgram ??
      ts.createSourceFile(file, read(file), ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX)
    return usesIn(file, source, fromProgram ? checker : undefined)
  })
}
