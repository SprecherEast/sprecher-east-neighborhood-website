import { createRequire } from 'node:module'

import { describe, expect, it } from 'vitest'

import {
  ADDRESS_FILE,
  ENTRY_FILE_NAMES,
  LAYER_FOLDER_NAMES,
  PAYLOAD_SITE_FOLDER,
  RULES,
} from './model.mjs'
import { boundariesConfig } from '../../eslint.boundaries.config.mjs'

describe('names the boundary lint takes from the model', () => {
  it('lists the four entry file names, without the extension', () => {
    expect(ENTRY_FILE_NAMES).toEqual(['index', 'server', 'actions', 'cms'])
  })

  // The address file is no entry file: code outside the area reads it through index.ts (L11, #1981)
  it('names the address file once, outside the entry files, in the rule and the lint', () => {
    expect(ADDRESS_FILE).toBe('paths.ts')
    expect(ENTRY_FILE_NAMES).not.toContain('paths')
    expect(RULES.find((r) => r.id === 'L11').title).toContain(ADDRESS_FILE)
    const policies = boundariesConfig.rules['boundaries/dependencies'][1].policies
    const core = policies.filter((p) => JSON.stringify(p.disallow ?? {}).includes(ADDRESS_FILE))
    expect(core.map((p) => p.message.match(/\(L\d+\)$/)?.[0])).toEqual(['(L1)', '(L3)'])
  })

  it('lists the five layer folders, without the slash', () => {
    expect(LAYER_FOLDER_NAMES).toEqual(['domain', 'application', 'data', 'cms', 'ui'])
  })

  it('does not count the preview route among the shell importing the adapter kit (G10)', () => {
    expect(RULES.find((r) => r.id === 'G10').items).toEqual([29])
  })

  // One folder of the adapter kit, named once, that the shell may import (#1865)
  it("names G10's one exception once, inside the adapter kit, in the rule and the lint", () => {
    expect(PAYLOAD_SITE_FOLDER).toBe('src/platform/payload/site/')
    expect(RULES.find((r) => r.id === 'G10').title).toContain('`site/`')
    const policies = boundariesConfig.rules['boundaries/dependencies'][1].policies
    const g10 = policies.find((p) => p.message?.endsWith('(G10)'))
    expect(g10.message).toContain(PAYLOAD_SITE_FOLDER.slice('src/'.length))
    expect(JSON.stringify(g10.disallow)).toContain('!(site)')
  })

  // Lint flags only imports that resolve to a real file, so lint-every-area.test.mjs can't try a
  // folder that doesn't exist; this runs G10's globs through the matcher the plugin itself uses
  it('refuses every kit path but the site/ folder itself, look-alike names included (G10)', () => {
    const fromPlugin = createRequire(
      createRequire(import.meta.url).resolve('eslint-plugin-boundaries'),
    )
    const picomatch = createRequire(fromPlugin.resolve('@boundaries/elements'))('picomatch')
    const policies = boundariesConfig.rules['boundaries/dependencies'][1].policies
    const globs = policies.find((p) => p.message?.endsWith('(G10)')).disallow.to.element
      .fileInternalPath
    const refused = (file) => picomatch.isMatch(file, globs)
    for (const file of [
      'payload/roles.ts',
      'payload/site.ts',
      'payload/siteMap.ts',
      'payload/admin/BeforeLogin.tsx',
      'payload/sitex/a.ts',
      'payload/siteMap/c.ts',
      'payload/site-tools/deep/d.ts',
    ]) {
      expect(refused(file), file).toBe(true)
    }
    expect(refused('payload/site/AdminBar.client.tsx')).toBe(false)
    expect(refused('payload/site/nested/part.tsx')).toBe(false)
  })
})

describe('the lint config built from the model', () => {
  const policies = boundariesConfig.rules['boundaries/dependencies'][1].policies
  const json = JSON.stringify(policies)

  it('keeps the entry-file pattern it had', () => {
    expect(json).toContain('!{index,server,actions,cms}.ts')
  })

  it('keeps the layer limits it had', () => {
    expect(json).toContain('{application,data,cms,ui}/**')
    expect(json).toContain('!{data/**,cms/**,cms.ts}')
  })

  it('reads the Payload sources from the model (lint-payload.test.mjs covers the list)', () => {
    expect(json).toContain(
      '"source":["payload","@payloadcms/*","lexical","@lexical/*","@payload-config"]',
    )
  })
})
