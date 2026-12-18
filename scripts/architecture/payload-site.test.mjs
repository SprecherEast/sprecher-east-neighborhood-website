import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { readRepository } from '../knowledge-map/reader.mjs'
import { readSourceImports } from '../knowledge-map/sourceImports.mjs'
import { PAYLOAD_SITE_FOLDER, classify } from './model.mjs'

/*
 * The Payload adapter kit's site/ folder is G10's one listed exception (#1865): the app shell may
 * import it, so it holds only the Payload-made parts shown on public pages and never passes the
 * rest of the kit on. A file there imports no other file of the kit; its own folder, the kernel and
 * packages are fine. Read with the scan's own import reader, so aliases and relative paths both
 * count.
 */
const root = path.resolve(import.meta.dirname, '../..')
const inSite = (file) => file.startsWith(PAYLOAD_SITE_FOLDER)
const inKit = (file) => {
  const { group, area } = classify(file)
  return group === 'services' && area === 'payload'
}

/** Each import of a site/ file that reaches another file of the adapter kit, as "file → target" */
const kitImportsFromSite = (sources) =>
  sources
    .filter(({ file }) => inSite(file))
    .flatMap(({ file, imports }) =>
      imports
        .filter(({ resolved }) => resolved && inKit(resolved) && !inSite(resolved))
        .map(({ resolved }) => `${file} → ${resolved}`),
    )

describe("the adapter kit's site/ folder imports nothing else of the kit", () => {
  const BAR = `${PAYLOAD_SITE_FOLDER}AdminBar.client.tsx`
  const source = (file, ...resolved) => ({ file, imports: resolved.map((r) => ({ resolved: r })) })

  it('flags a site/ file that imports another kit file, and nothing else', () => {
    const found = kitImportsFromSite([
      source(
        BAR,
        'src/platform/payload/roles.ts',
        'src/platform/payload/admin/BeforeLogin.tsx',
        `${PAYLOAD_SITE_FOLDER}other.ts`,
        'src/platform/lib/cn.ts',
        null,
      ),
      source('src/platform/payload/published.ts', 'src/platform/payload/roles.ts'),
    ])
    expect(found).toEqual([
      `${BAR} → src/platform/payload/roles.ts`,
      `${BAR} → src/platform/payload/admin/BeforeLogin.tsx`,
    ])
  })

  it('holds for the real folder', () => {
    const repository = readRepository(root)
    const outside = repository.files.filter((file) => !inSite(file))
    const sources = readSourceImports({
      files: repository.files,
      read: repository.read,
      ignored: [...repository.ignored, ...outside],
    })
    expect(sources.map(({ file }) => file)).toContain(BAR)
    expect(kitImportsFromSite(sources)).toEqual([])
  }, 60_000)
})
