import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { publishRuleLists, renderPublishRuleFile, TARGET } from './generate-publish-rule-lists.mjs'

/**
 * `intelligence/safety.yaml` and `intelligence/sources.yaml` are the one definition of what the
 * publish rule (#1502) holds; the server reads a generated copy because `src/` may not import
 * `intelligence/`. A copy that differs from the YAML fails here.
 */
describe('the publish rule lists', () => {
  it('are exactly what the YAML files make, so they cannot drift from the one definition', async () => {
    expect(readFileSync(TARGET, 'utf8')).toBe(await renderPublishRuleFile())
  })

  it('keep the always-held sources and the official ones apart, each with its sites', () => {
    const lists = publishRuleLists(
      { version: 2, meaning: 'm', sources: ['police'] },
      {
        sources: [
          {
            id: 'city',
            reliability: 'official',
            canonicalUrl: 'https://www.cityofmadison.com/news',
            feedUrl: 'https://www.cityofmadison.com/feed',
            example: { url: 'https://maps.cityofmadison.com/x' },
          },
          { id: 'paper', reliability: 'established-media', canonicalUrl: 'https://paper.com/' },
          { id: 'odd', reliability: 'official', canonicalUrl: 'not a link' },
        ],
      },
    )
    expect(lists.safety).toEqual({ version: 2, meaning: 'm', sources: ['police'] })
    expect(lists.trusted).toEqual([
      { id: 'city', sites: ['cityofmadison.com', 'maps.cityofmadison.com'] },
      { id: 'odd', sites: [] },
    ])
  })
})
