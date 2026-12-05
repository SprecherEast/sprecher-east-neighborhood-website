/**
 * The imports of every source file, read with the TypeScript compiler (#1706, decision 0026 3.3 steps 1 and 2: classify the files, then read the imports with the compiler):
 * each module specifier resolved the way the build resolves it (relative paths and the aliases of the
 * project's own `tsconfig.json`, with extensions and index files), and flagged value or type-only. Tests,
 * stories and `testing/` folders are left out. Pure: the files, and a way to read them (`tsconfig.json`
 * included), are given; nothing touches the disk.
 */
import ts from 'typescript'

const SOURCE = /^src\/.*\.(ts|tsx)$/
const TEST_FILE = /\.(test|spec|stories)\.[a-z]+$|\/testing\//
const ROOT = '/'

/** Whether a repository path is application source: under `src/`, TypeScript, and not a test, story or testing file. */
export const isSourceFile = (file) => SOURCE.test(file) && !TEST_FILE.test(file)

const TSCONFIG = 'tsconfig.json'

/**
 * The compiler options of the project's own `tsconfig.json` text (`baseUrl`, `paths`, `resolveJsonModule`
 * and the rest), made absolute against the repository root. Throws when the text is missing or not valid,
 * so a scan never guesses at an alias.
 */
export function compilerOptionsOf(text) {
  if (text === undefined) throw new Error(`${TSCONFIG} is not in the repository`)
  const { config, error } = ts.parseConfigFileTextToJson(TSCONFIG, text)
  if (error)
    throw new Error(`${TSCONFIG}: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`)
  if (config.extends !== undefined)
    throw new Error(
      `${TSCONFIG}: "extends" is not read by the scan; put the options in the file itself`,
    )
  const { options, errors } = ts.convertCompilerOptionsFromJson(
    config.compilerOptions ?? {},
    ROOT,
    TSCONFIG,
  )
  if (errors.length > 0)
    throw new Error(`${TSCONFIG}: ${ts.flattenDiagnosticMessageText(errors[0].messageText, ' ')}`)
  return { ...options, noEmit: true, incremental: false }
}

/** Whether a `paths` key (`@/*`, `@payload-config`) names the specifier. */
function matchesKey(key, specifier) {
  const star = key.indexOf('*')
  if (star === -1) return key === specifier
  const head = key.slice(0, star)
  const tail = key.slice(star + 1)
  return (
    specifier.length >= key.length - 1 && specifier.startsWith(head) && specifier.endsWith(tail)
  )
}

/**
 * The alias keys of the project's `paths` that point into the repository. A key that points into
 * `node_modules` (a type shim for a package) stays a package.
 */
function localAliasKeys(options) {
  return Object.entries(options.paths ?? {})
    .filter(([, targets]) => !targets.some((target) => target.includes('node_modules')))
    .map(([key]) => key)
}

/** The package a specifier comes from, or null for a relative path, a configured alias or a Node built-in. */
function packageOf(specifier, aliasKeys) {
  if (/^(\.|node:)/.test(specifier) || aliasKeys.some((key) => matchesKey(key, specifier)))
    return null
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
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
  visit(source)
  return found
}

/**
 * `[{ file, imports }]` for every source file, sorted by file. Each import is
 * `{ specifier, resolved, package, typeOnly }`: `resolved` the repository path of the file it names (or
 * null), `package` the outside package (or null), `typeOnly` true only when every statement that imports
 * the specifier in that file is type-only. A specifier counts once per file.
 */
export function readSourceImports({ files, read }) {
  const options = compilerOptionsOf(read(TSCONFIG))
  const aliasKeys = localAliasKeys(options)
  const host = hostOver(files)
  const cache = ts.createModuleResolutionCache(ROOT, (name) => name, options)
  return files
    .filter(isSourceFile)
    .sort()
    .map((file) => {
      const merged = new Map()
      for (const { specifier, typeOnly } of statements(file, read(file))) {
        merged.set(specifier, (merged.get(specifier) ?? true) && typeOnly)
      }
      const imports = [...merged].map(([specifier, typeOnly]) => {
        const name = packageOf(specifier, aliasKeys)
        const hit = name
          ? undefined
          : ts.resolveModuleName(specifier, ROOT + file, options, host, cache).resolvedModule
        const resolved = hit?.resolvedFileName.startsWith(ROOT)
          ? hit.resolvedFileName.slice(ROOT.length)
          : null
        return { specifier, resolved, package: name, typeOnly }
      })
      return { file, imports }
    })
}
