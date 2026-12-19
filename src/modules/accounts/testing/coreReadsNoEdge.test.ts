import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/*
 * What lint can't see in Accounts' core (decision 0026 §3.2, #1904): no file in `application/`
 * reads the clock, the environment or the site's address. Each use case takes the time (or a clock
 * to read later, as adding a passkey and the hooks' notes do) and the settings from the
 * composition roots, `actions.ts`, `server.ts` and `cms.ts`. This reads each source file's syntax,
 * so a comment that names one of these never counts.
 */

const APPLICATION = path.join(process.cwd(), 'src/modules/accounts/application')

/** The core's source files, without their tests. */
const sources = readdirSync(APPLICATION).filter(
  (name) => name.endsWith('.ts') && !name.endsWith('.test.ts'),
)

/** The site's address comes from this module; only a composition root may import it. */
const SITE_ADDRESS_MODULE = '@/platform/lib/getURL'

/** Each place in `code` that reads the clock, the environment or the site's address. */
function edgeReads(code: string): string[] {
  const file = ts.createSourceFile('file.ts', code, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    const text = node.getText(file)
    if (ts.isNewExpression(node) && text.startsWith('new Date') && !node.arguments?.length) {
      found.push(text)
    } else if (
      ts.isCallExpression(node) &&
      /^(Date|performance)\.now$/.test(node.expression.getText(file))
    ) {
      found.push(text)
    } else if (ts.isPropertyAccessExpression(node) && text === 'process.env') {
      found.push(text)
    } else if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === SITE_ADDRESS_MODULE
    ) {
      found.push(`import from ${SITE_ADDRESS_MODULE}`)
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
      'process.env',
      'performance.now()',
    ])
  })
})
