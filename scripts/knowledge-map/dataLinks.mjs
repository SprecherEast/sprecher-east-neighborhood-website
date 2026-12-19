/**
 * The data links an owner declares in its contract (rule D2, decision 0026 3.3 step 4, #1778,
 * #1879): a relation field of another owner's content type that points at the owner's types is
 * allowed once the owner's contract lists it. Each owner keeps one `DATA_LINKS` list: the shared
 * content base beside its categorized trait's store (`CONTENT_BASE.dataLinks`), and each business
 * area in its own `cms/dataLinks.ts` (`DATA_LINKS_FILE`). A row counts only for a type its owner
 * owns, which the D2 check decides (`findings.mjs`), so no owner can allow a link to another's.
 * The list is read from the file's text, as written: only rows that are object literals with a
 * plain string `from` (the content type's slug), `field` (the field's path, as the data model
 * names it) and `to` (the owner's type) count, so a declaration the scan can't read declares
 * nothing and the link stays a violation.
 * Pure: the files, and a way to read them, are given.
 */
import ts from 'typescript'

import { AREAS, CONTENT_BASE, DATA_LINKS_EXPORT, DATA_LINKS_FILE } from '../architecture/model.mjs'

const PARTS = ['from', 'field', 'to']

const exported = (node) =>
  (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)

/** `[…] as const` and `[…] satisfies T` are the list itself. */
function unwrap(node) {
  let inner = node
  while (inner && (ts.isAsExpression(inner) || ts.isSatisfiesExpression(inner)))
    inner = inner.expression
  return inner
}

/** A row's parts, or null when it isn't an object literal of plain strings with every part. */
function rowOf(element) {
  if (!ts.isObjectLiteralExpression(element)) return null
  const row = {}
  for (const property of element.properties) {
    if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name)) return null
    if (!ts.isStringLiteral(property.initializer)) return null
    row[property.name.text] = property.initializer.text
  }
  return PARTS.every((part) => typeof row[part] === 'string')
    ? Object.fromEntries(PARTS.map((part) => [part, row[part]]))
    : null
}

/** The rows of the exported `DATA_LINKS` list in one contract file. */
function declaredIn(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS)
  const rows = []
  for (const node of source.statements) {
    if (!ts.isVariableStatement(node) || !exported(node)) continue
    for (const declaration of node.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || declaration.name.text !== DATA_LINKS_EXPORT)
        continue
      const list = unwrap(declaration.initializer)
      if (!list || !ts.isArrayLiteralExpression(list)) continue
      rows.push(...list.elements.map(rowOf).filter(Boolean))
    }
  }
  return rows
}

/** Every declared data link: `{ owner, from, field, to }`. */
export function readDataLinks({ files, read }) {
  const contracts = [
    { owner: CONTENT_BASE.key, file: CONTENT_BASE.dataLinks },
    ...AREAS.map(({ folder }) => ({
      owner: folder,
      file: `src/modules/${folder}/${DATA_LINKS_FILE}`,
    })),
  ]
  return contracts
    .filter(({ file }) => files.includes(file))
    .flatMap(({ owner, file }) =>
      declaredIn(file, read(file) ?? '').map((row) => ({ owner, ...row })),
    )
}
