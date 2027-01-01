// The developer pages are never part of the site (#1530): the site's own app holds no route for
// them, so there is nothing on sprechereast.com or a pull request preview to answer or to forget to
// hide. They exist only as the plain files ops/developer-site.sh publishes at dev.sprechereast.com.
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..')
const SITE_APP = path.join(ROOT, 'src/app')

/** Every folder under `dir` (route segments, route groups included), as paths below it. */
function folders(dir: string, base = ''): string[] {
  return fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(base, entry.name)
    return entry.isDirectory() ? [relative, ...folders(dir, relative)] : []
  })
}

describe('the site does not hold the developer pages', () => {
  const pageFolders = ['showcase', 'developer'] // the developer pages' routes, and the old name of a group
  it.each(pageFolders)('has no `%s` route in src/app', (name) => {
    const found = folders(SITE_APP).filter((folder) =>
      folder.split(path.sep).some((part) => part === name || part === `(${name})`),
    )
    expect(found).toEqual([])
  })

  it('does not export the site as static files, which would drop the app', () => {
    const config = fs.readFileSync(path.join(ROOT, 'next.config.js'), 'utf8')
    expect(config).not.toMatch(/output:\s*['"]export['"]/)
  })

  it('lists no developer page in the sitemap', () => {
    const sitemap = fs.readFileSync(path.join(SITE_APP, 'sitemap.ts'), 'utf8')
    expect(sitemap).not.toMatch(/showcase|developer/i)
  })

  it('keeps the developer pages outside src/, so the site build never compiles them', () => {
    expect(fs.existsSync(path.join(ROOT, 'developer/app/layout.tsx'))).toBe(true)
    expect(fs.existsSync(path.join(ROOT, 'src/developer'))).toBe(false)
  })
})

/** The folder a file's `@/…` or relative import lands in; a package name lands in neither project. */
function target(file: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) return path.join(ROOT, 'src', specifier.slice(2))
  if (specifier.startsWith('.')) return path.resolve(path.dirname(file), specifier)
  return specifier.startsWith('developer') ? path.join(ROOT, specifier) : null
}

/** Every address a file names: `import`, `export … from`, `import()`, `require()`, CSS `@import` and `@source` */
const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire(?:\.resolve)?\s*\(\s*|@(?:import|source)\s+(?:url\(\s*)?)(['"`])([^'"`\n]+)\1/g

function reachesDeveloper(file: string, text: string): string[] {
  const developer = path.join(ROOT, 'developer')
  return [...text.matchAll(SPECIFIER)]
    .map(([, , specifier = '']) => specifier)
    .filter((specifier) => {
      const landing = target(file, specifier)
      return landing === developer || landing?.startsWith(developer + path.sep)
    })
}

describe('the site never loads a developer page’s script', () => {
  const sample = path.join(ROOT, 'src/app/page.tsx')
  it.each([
    "import { A } from '../../developer/app/showcase/live/Playground.client'",
    "import '../../developer/app/globals.css'",
    "export * from '../../developer/app/showcase/shortList'",
    "const a = dynamic(() => import('../../developer/app/showcase/page'))",
    "const a = require('@/../developer/app/showcase/page')",
    "@source '../../developer/app';",
  ])('sees %s', (line) => {
    expect(reachesDeveloper(sample, line)).toHaveLength(1)
  })

  it('leaves the site’s own imports alone', () => {
    expect(reachesDeveloper(sample, "import { Button } from '@/platform/ui/Button'")).toEqual([])
  })

  it('finds no file of the site that loads one', () => {
    const src = path.join(ROOT, 'src')
    const files = fs
      .readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(?:[cm]?[jt]sx?|css|mdx)$/.test(file))
      .map((file) => path.join(src, file))
    expect(files.length).toBeGreaterThan(500)
    const found = files.flatMap((file) =>
      reachesDeveloper(file, fs.readFileSync(file, 'utf8')).map(
        (specifier) => `${path.relative(ROOT, file)} loads ${specifier}`,
      ),
    )
    expect(found).toEqual([])
  })

  it('has no shortcut from the site’s settings into the developer pages', () => {
    const { compilerOptions } = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'tsconfig.json'), 'utf8'),
    ) as { compilerOptions: { paths?: Record<string, string[]> } }
    expect(
      Object.values(compilerOptions.paths ?? {})
        .flat()
        .join(' '),
    ).not.toMatch(/developer/)
    expect(fs.readFileSync(path.join(ROOT, 'next.config.js'), 'utf8')).not.toMatch(
      /transpilePackages[^\]]*developer|resolveAlias[^}]*developer/,
    )
  })
})
