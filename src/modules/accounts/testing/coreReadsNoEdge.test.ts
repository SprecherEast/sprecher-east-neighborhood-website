import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/*
 * What lint can't see in Accounts' core (decision 0026 §3.2, #1904): no file in `application/`
 * reads the clock, the environment or the site's address. Each use case takes the time (or a clock
 * to read later, as adding a passkey and the hooks' notes do) and the settings from the
 * composition roots, `actions.ts`, `server.ts` and `cms.ts`. ESLint's import rules can't see a read,
 * so this reads each source file's syntax: a comment that names one of these never counts, and a
 * read through `globalThis`, by a quoted key in brackets (`process['env']`, `globalThis['process']`,
 * `Date['now']()`), by destructuring or by a relative path does (#1909).
 */

const APPLICATION = path.join(process.cwd(), 'src/modules/accounts/application')

/** The core's source files, without their tests. */
const sources = readdirSync(APPLICATION).filter(
  (name) => name.endsWith('.ts') && !name.endsWith('.test.ts'),
)

/** The site's address comes from this module; only a composition root may import it. */
const SITE_ADDRESS_MODULE = '@/platform/lib/getURL'
const SITE_ADDRESS_FILE = path.join(process.cwd(), 'src/platform/lib/getURL')

/** Whether `specifier`, imported from a file in `dir`, is the site-address module. */
function isSiteAddress(specifier: string, dir: string): boolean {
  if (specifier.startsWith('.')) {
    return path.resolve(dir, specifier).replace(/\.ts$/, '') === SITE_ADDRESS_FILE
  }
  return specifier.replace(/\.ts$/, '') === SITE_ADDRESS_MODULE
}

/**
 * The names an access chain reads, dotted, with a bracket key in quotes read as a name and without
 * a leading `globalThis`, so `globalThis['Date']['now']` reads as `Date.now`; `null` for any other
 * expression.
 */
function accessPath(node: ts.Expression): string | null {
  if (ts.isIdentifier(node)) return node.text
  if (ts.isPropertyAccessExpression(node)) {
    const base = accessPath(node.expression)
    return base === null ? null : `${base}.${node.name.text}`
  }
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    const base = accessPath(node.expression)
    return base === null ? null : `${base}.${node.argumentExpression.text}`
  }
  return null
}
const unprefixed = (node: ts.Expression) => accessPath(node)?.replace(/^globalThis\./, '') ?? null

/** Whether `node` is `globalThis['process']`, the bracket form of the global. */
const isBracketedProcess = (node: ts.Node) =>
  ts.isElementAccessExpression(node) && accessPath(node) === 'globalThis.process'

/** Whether `node` names the global `process`: not a property name, a key or a declared name. */
function isProcessReference(node: ts.Node): boolean {
  if (!ts.isIdentifier(node) || node.text !== 'process') return false
  const parent = node.parent
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    return parent.expression.getText() === 'globalThis'
  }
  if (ts.isPropertyAssignment(parent) && parent.name === node) return false
  if (ts.isBindingElement(parent) && parent.propertyName === node) return false
  return !(
    (ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isBindingElement(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isImportSpecifier(parent)) &&
    parent.name === node
  )
}

/** The module a static or dynamic import, or a re-export, names. */
function moduleNamed(node: ts.Node): string | null {
  if (
    (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
    node.moduleSpecifier &&
    ts.isStringLiteral(node.moduleSpecifier)
  ) {
    return node.moduleSpecifier.text
  }
  if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword &&
    node.arguments[0] &&
    ts.isStringLiteral(node.arguments[0])
  ) {
    return node.arguments[0].text
  }
  return null
}

/** Each place in `code`, a file in `dir`, that reads the clock, the environment or the site's address. */
function edgeReads(code: string, dir = APPLICATION): string[] {
  const file = ts.createSourceFile('file.ts', code, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    const imported = moduleNamed(node)
    if (imported !== null && isSiteAddress(imported, dir)) {
      found.push(`import from ${imported}`)
    } else if (
      ts.isNewExpression(node) &&
      unprefixed(node.expression) === 'Date' &&
      !node.arguments?.length
    ) {
      found.push(node.getText(file))
    } else if (
      ts.isCallExpression(node) &&
      ['Date.now', 'performance.now'].includes(unprefixed(node.expression) ?? '')
    ) {
      found.push(node.getText(file))
    } else if (isProcessReference(node)) {
      found.push(`process in ${node.parent.getText(file)}`)
    } else if (isBracketedProcess(node)) {
      found.push(`process in ${node.getText(file)}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

describe('Accounts’ core reads no clock, environment or site address (#1904)', () => {
  it('finds the source files to read', () => {
    expect(sources.length).toBeGreaterThan(10)
  })

  it.each(sources)('%s reads none of them', (name) => {
    expect(edgeReads(readFileSync(path.join(APPLICATION, name), 'utf8'))).toEqual([])
  })

  it('catches each kind, and not a date made from a stored value or a word in a comment', () => {
    const code = [
      '// new Date() and process.env in a comment',
      "import { getServerSideURL } from '@/platform/lib/getURL'",
      'const a = new Date()',
      'const b = new Date',
      'const c = Date.now()',
      'const d = process.env.NEXT_PUBLIC_SERVER_URL',
      'const e = new Date(stored)',
      'const f = performance.now()',
    ].join('\n')
    expect(edgeReads(code)).toEqual([
      `import from ${SITE_ADDRESS_MODULE}`,
      'new Date()',
      'new Date',
      'Date.now()',
      'process in process.env',
      'performance.now()',
    ])
  })

  it('catches the same reads through globalThis, brackets, destructuring or a relative path (#1909)', () => {
    const code = [
      'const { env } = process',
      "const a = process['env']",
      'const b = globalThis.process.env',
      'const c = globalThis.Date.now()',
      'const d = new globalThis.Date()',
      "import { getServerSideURL } from '../../../platform/lib/getURL'",
      "export { getClientSideURL } from '../../../platform/lib/getURL.ts'",
      "const e = await import('@/platform/lib/getURL')",
      "const f = globalThis['process'].env",
      "const g = Date['now']()",
      "const h = new globalThis['Date']()",
    ].join('\n')
    expect(edgeReads(code)).toEqual([
      'process in { env } = process',
      "process in process['env']",
      'process in globalThis.process',
      'globalThis.Date.now()',
      'new globalThis.Date()',
      'import from ../../../platform/lib/getURL',
      'import from ../../../platform/lib/getURL.ts',
      `import from ${SITE_ADDRESS_MODULE}`,
      "process in globalThis['process']",
      "Date['now']()",
      "new globalThis['Date']()",
    ])
  })

  it('lets a name that only looks like one of them pass: a property, a key or a relative path elsewhere', () => {
    const code = [
      'const a = request.process',
      'const b = { process: 1 }',
      'const { process: step } = flows',
      "import { getURL } from './getURL'",
      'const c = stored.Date.now',
      "const d = stored['process']",
      "const e = stored['Date']['now']()",
    ].join('\n')
    expect(edgeReads(code)).toEqual([])
  })
})
