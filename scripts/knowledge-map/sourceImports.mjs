/**
 * The imports of every source file, read with the TypeScript compiler (#1706, decision 0026 3.3 step 1):
 * each module specifier resolved the way the build resolves it (relative paths and the `@/` alias, with
 * extensions and index files), and flagged value or type-only. Tests, stories and `testing/` folders are
 * left out. Pure: the files, and a way to read them, are given; nothing touches the disk.
 */
import ts from 'typescript'

const SOURCE = /^src\/.*\.(ts|tsx)$/
const TEST_FILE = /\.(test|spec|stories)\.[a-z]+$|\/testing\//
const ROOT = '/'

/** Whether a repository path is application source: under `src/`, TypeScript, and not a test, story or testing file. */
export const isSourceFile = (file) => SOURCE.test(file) && !TEST_FILE.test(file)

/** The package a specifier comes from, or null for a local path, an alias or a Node built-in. */
function packageOf(specifier) {
  if (/^(\.|@\/|@payload-config$|node:)/.test(specifier)) return null
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

// The compiler options that matter for resolving: the `@/` alias and the Payload config alias, as in tsconfig.json.
const OPTIONS = {
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  module: ts.ModuleKind.ESNext,
  target: ts.ScriptTarget.ESNext,
  baseUrl: ROOT,
  paths: { '@payload-config': ['src/payload.config.ts'], '@/*': ['src/*'] },
}

/** A resolution host over the list of repository files, so the compiler reads nothing from disk. */
function hostOver(files) {
  const known = new Set(files.map((file) => ROOT + file))
  const folders = new Set([ROOT])
  for (const file of known) {
    for (let at = file.lastIndexOf('/'); at > 0; at = file.lastIndexOf('/', at - 1))
      folders.add(file.slice(0, at))
  }
  return {
    fileExists: (file) => known.has(file),
    directoryExists: (folder) => folders.has(folder.replace(/\/$/, '') || ROOT),
    readFile: () => undefined,
    getCurrentDirectory: () => ROOT,
    realpath: (file) => file,
  }
}

const isTypeNames = (elements) => elements?.length > 0 && elements.every((e) => e.isTypeOnly)

/** `{ specifier, typeOnly }` of each import, re-export and dynamic import in the text, in order. */
function statements(file, text) {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, false, kind)
  const found = []
  const add = (node, typeOnly) => {
    if (node && ts.isStringLiteralLike(node)) found.push({ specifier: node.text, typeOnly })
  }
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause
      const named = clause?.namedBindings
      const typeOnly =
        Boolean(clause?.isTypeOnly) ||
        (!clause?.name &&
          named !== undefined &&
          ts.isNamedImports(named) &&
          isTypeNames(named.elements))
      add(node.moduleSpecifier, typeOnly)
    } else if (ts.isExportDeclaration(node)) {
      const typeOnly =
        node.isTypeOnly ||
        (node.exportClause !== undefined &&
          ts.isNamedExports(node.exportClause) &&
          isTypeNames(node.exportClause.elements))
      add(node.moduleSpecifier, typeOnly)
    } else if (ts.isImportTypeNode(node)) {
      // `import('x').T` and `typeof import('x')` in a type position
      if (ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true)
    } else if (ts.isImportEqualsDeclaration(node)) {
      if (ts.isExternalModuleReference(node.moduleReference))
        add(node.moduleReference.expression, node.isTypeOnly)
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0
    ) {
      add(node.arguments[0], false)
    }
    ts.forEachChild(node, visit)
  }
  // a file with no `import(` has only top-level statements to read: skip the walk of every expression
  if (text.includes('import(')) visit(source)
  else source.statements.forEach(visit)
  return found
}

/**
 * `[{ file, imports }]` for every source file, sorted by file. Each import is
 * `{ specifier, resolved, package, typeOnly }`: `resolved` the repository path of the file it names (or
 * null), `package` the outside package (or null), `typeOnly` true only when every statement that imports
 * the specifier in that file is type-only. A specifier counts once per file.
 */
export function readSourceImports({ files, read }) {
  const host = hostOver(files)
  const cache = ts.createModuleResolutionCache(ROOT, (name) => name, OPTIONS)
  return files
    .filter(isSourceFile)
    .sort()
    .map((file) => {
      const merged = new Map()
      for (const { specifier, typeOnly } of statements(file, read(file))) {
        merged.set(specifier, (merged.get(specifier) ?? true) && typeOnly)
      }
      const imports = [...merged].map(([specifier, typeOnly]) => {
        const name = packageOf(specifier)
        const hit = name
          ? undefined
          : ts.resolveModuleName(specifier, ROOT + file, OPTIONS, host, cache).resolvedModule
        const resolved = hit?.resolvedFileName.startsWith(ROOT)
          ? hit.resolvedFileName.slice(ROOT.length)
          : null
        return { specifier, resolved, package: name, typeOnly }
      })
      return { file, imports }
    })
}
