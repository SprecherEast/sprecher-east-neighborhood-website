import { describe, expect, it } from 'vitest'

import {
  ENTRY_FILE_NAMES,
  LAYER_FOLDER_NAMES,
  PAYLOAD_PACKAGE_SOURCES,
  PACKAGE_FAMILIES,
  RULES,
} from './model.mjs'
import { boundariesConfig } from '../../eslint.boundaries.config.mjs'

describe('names the boundary lint takes from the model', () => {
  it('lists the four entry file names, without the extension', () => {
    expect(ENTRY_FILE_NAMES).toEqual(['index', 'server', 'actions', 'cms'])
  })

  it('lists the five layer folders, without the slash', () => {
    expect(LAYER_FOLDER_NAMES).toEqual(['domain', 'use-cases', 'data', 'cms', 'ui'])
  })

  it('lists the Payload packages the lint matches, inside the payload family', () => {
    expect(PAYLOAD_PACKAGE_SOURCES).toEqual(['payload', '@payloadcms/*'])
    const payload = PACKAGE_FAMILIES.find((f) => f.key === 'payload')
    expect(payload.sources).toBe(PAYLOAD_PACKAGE_SOURCES)
  })

  it('does not count the preview route among the shell importing the adapter kit (G10)', () => {
    expect(RULES.find((r) => r.id === 'G10').items).toEqual([29])
  })
})

describe('the lint config built from the model', () => {
  const policies = boundariesConfig.rules['boundaries/dependencies'][1].policies
  const json = JSON.stringify(policies)

  it('keeps the entry-file pattern it had', () => {
    expect(json).toContain('!{index,server,actions,cms}.ts')
  })

  it('keeps the layer limits it had', () => {
    expect(json).toContain('{use-cases,data,cms,ui}/**')
    expect(json).toContain('!{data/**,cms/**,cms.ts}')
  })

  it('keeps the Payload sources it had', () => {
    expect(json).toContain('"source":["payload","@payloadcms/*"]')
    expect(json).toContain('"next","react","react-dom","payload","@payloadcms/*"')
  })
})
