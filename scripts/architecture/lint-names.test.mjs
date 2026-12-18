import { describe, expect, it } from 'vitest'

import { ENTRY_FILE_NAMES, LAYER_FOLDER_NAMES, PAYLOAD_SITE_FOLDER, RULES } from './model.mjs'
import { boundariesConfig } from '../../eslint.boundaries.config.mjs'

describe('names the boundary lint takes from the model', () => {
  it('lists the four entry file names, without the extension', () => {
    expect(ENTRY_FILE_NAMES).toEqual(['index', 'server', 'actions', 'cms'])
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
