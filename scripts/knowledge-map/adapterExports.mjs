/**
 * The exports of each area's adapter file (`ADAPTER_FILE`, rule L12, #1777) that it may not have.
 * The entry files may import that one data/ file to bind the adapter, so it must export only the
 * area's adapter: one constant typed by a type imported from the area's `domain/ports.ts`. Anything
 * else (a query, a re-export, an untyped value) would pass a raw data/ read through the exemption.
 * Lint refuses the same forms (`adapterFileConfig`); this also checks where the type comes from.
 * Pure: the files, and a way to read them, are given.
 */
import ts from 'typescript'

import { ADAPTER_FILE } from '../architecture/model.mjs'

const PORTS = '../domain/ports'
const ADAPTER = new RegExp(`^src/modules/[^/]+/${ADAPTER_FILE.replaceAll('.', '\\.')}$`)
const isAdapterFile = (file) => ADAPTER.test(file)

const exported = (node) =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword)

/** The type names a file imports from its area's ports. */
function portTypes(source) {
  const names = new Set()
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || node.moduleSpecifier.text !== PORTS) continue
    const bindings = node.importClause?.namedBindings
    if (bindings && ts.isNamedImports(bindings))
      for (const element of bindings.elements) names.add(element.name.text)
  }
  return names
}

/** Whether a declaration is `<name>: <a ports type>`. */
const typedByPort = (declaration, ports) =>
  Boolean(
    declaration.type &&
    ts.isTypeReferenceNode(declaration.type) &&
    ts.isIdentifier(declaration.type.typeName) &&
    ports.has(declaration.type.typeName.text),
  )

/** One adapter file's disallowed exports: `{ file, line, name }`. */
function disallowedExports(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS)
  const ports = portTypes(source)
  const found = []
  const add = (node, name) =>
    found.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, name })
  let adapters = 0
  for (const node of source.statements) {
    if (ts.isExportDeclaration(node)) add(node, node.moduleSpecifier ? 're-export' : 'export list')
    else if (ts.isExportAssignment(node)) add(node, 'default export')
    else if (ts.isVariableStatement(node) && exported(node)) {
      const constant = (node.declarationList.flags & ts.NodeFlags.Const) !== 0
      for (const declaration of node.declarationList.declarations) {
        const name = declaration.name.getText(source)
        if (!constant || !typedByPort(declaration, ports)) add(node, name)
        // Exactly one value: a second adapter is one more way out of data/
        else if (++adapters > 1) add(node, name)
      }
    } else if (exported(node)) add(node, node.name?.getText(source) ?? 'declaration')
  }
  return found
}

/** Every adapter file's disallowed exports, in file and line order. */
export function readAdapterExports({ files, read }) {
  return files
    .filter(isAdapterFile)
    .sort()
    .flatMap((file) => disallowedExports(file, read(file) ?? ''))
}
