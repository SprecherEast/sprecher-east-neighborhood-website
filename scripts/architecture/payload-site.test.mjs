import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { readRepository } from '../knowledge-map/reader.mjs'
import { readSourceImports } from '../knowledge-map/sourceImports.mjs'
import { COMPOSITION_ROOT, GENERATED_TYPES_FILE, PAYLOAD_SITE_FOLDER, classify } from './model.mjs'

/*
 * The Payload adapter kit's site/ folder is G10's one listed exception (#1865): the app shell may
 * import it, so it holds only the Payload-made parts shown on public pages and never passes the
 * rest of the kit on, or a query. A file there imports no other file of the kit, and nothing that
 * queries content: not the `payload` package (its Local API), the config or the generated types.
 * Its own folder, the kernel and other packages (Payload's own UI parts, such as the admin bar)
 * are fine. Read with the scan's own import reader, so aliases and relative paths both count.
 */
const root = path.resolve(import.meta.dirname, '../..')
const inSite = (file) => file.startsWith(PAYLOAD_SITE_FOLDER)
const inKit = (file) => {
  const { group, area } = classify(file)
  return group === 'services' && area === 'payload'
}

const QUERY_FILES = [COMPOSITION_ROOT, GENERATED_TYPES_FILE]
const refused = ({ resolved, package: pkg }) =>
  pkg === 'payload' ||
  (resolved && (QUERY_FILES.includes(resolved) || (inKit(resolved) && !inSite(resolved))))

/** Each import of a site/ file that reaches the rest of the kit or a query, as "file → target" */
const refusedFromSite = (sources) =>
  sources
    .filter(({ file }) => inSite(file))
    .flatMap(({ file, imports }) =>
      imports.filter(refused).map(({ resolved, package: pkg }) => `${file} → ${resolved ?? pkg}`),
    )

describe("the adapter kit's site/ folder imports nothing else of the kit, and no query", () => {
  const BAR = `${PAYLOAD_SITE_FOLDER}AdminBar.client.tsx`
  const source = (file, ...resolved) => ({ file, imports: resolved.map((r) => ({ resolved: r })) })
  const pkg = (name) => ({ resolved: null, package: name })

  it('flags a site/ file that imports another kit file, and nothing else', () => {
    const found = refusedFromSite([
      source(
        BAR,
        'src/platform/payload/roles.ts',
        'src/platform/payload/admin/BeforeLogin.tsx',
        `${PAYLOAD_SITE_FOLDER}other.ts`,
        'src/platform/lib/paging.ts',
        null,
      ),
      source('src/platform/payload/published.ts', 'src/platform/payload/roles.ts'),
    ])
    expect(found).toEqual([
      `${BAR} → src/platform/payload/roles.ts`,
      `${BAR} → src/platform/payload/admin/BeforeLogin.tsx`,
    ])
  })

  it("flags a site/ file that queries content, and not Payload's own UI packages", () => {
    const found = refusedFromSite([
      {
        file: BAR,
        imports: [
          pkg('payload'),
          { resolved: COMPOSITION_ROOT, package: null },
          { resolved: GENERATED_TYPES_FILE, package: null },
          pkg('@payloadcms/admin-bar'),
          pkg('react'),
        ],
      },
    ])
    expect(found).toEqual([
      `${BAR} → payload`,
      `${BAR} → ${COMPOSITION_ROOT}`,
      `${BAR} → ${GENERATED_TYPES_FILE}`,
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
    expect(refusedFromSite(sources)).toEqual([])
  }, 60_000)
})
