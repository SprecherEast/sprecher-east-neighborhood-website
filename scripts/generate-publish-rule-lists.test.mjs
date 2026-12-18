import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  minLeadDaysOf,
  publishRuleLists,
  renderPublishRuleFile,
  routineOf,
  TARGET,
} from './generate-publish-rule-lists.mjs'

/**
 * `intelligence/safety.yaml` (its routine definition too, #1658), `intelligence/sources.yaml` and
 * `intelligence/pipeline.yaml`'s lead time are the one definition of what the publish rule (#1502)
 * and the publisher (#1976) hold; the server reads a generated copy because `src/` may not import
 * `intelligence/`. A copy that differs from the YAML fails here.
 */
describe('the publish rule lists', () => {
  it('are exactly what the YAML files make, so they cannot drift from the one definition', async () => {
    expect(readFileSync(TARGET, 'utf8')).toBe(await renderPublishRuleFile())
  })

  const registry = {
    sources: [
      {
        id: 'city',
        reliability: 'official',
        canonicalUrl: 'https://www.cityofmadison.com/News?category=1',
        feedUrl: 'https://www.cityofmadison.com/news/feed',
        example: { url: 'https://maps.cityofmadison.com/x/y' },
      },
      {
        id: 'police',
        reliability: 'official',
        canonicalUrl: 'https://www.cityofmadison.com/police/incident-reports',
        feedUrl: 'https://www.cityofmadison.com/feed/incident-reports',
      },
      { id: 'paper', reliability: 'established-media', canonicalUrl: 'https://paper.com/' },
      { id: 'odd', reliability: 'official', canonicalUrl: 'not a link' },
    ],
  }

  it('gives each source its locations: the host and the first part of each address’s path', () => {
    const lists = publishRuleLists(
      { version: 2, meaning: 'm', routine: 'r', sources: ['police', 'paper'] },
      registry,
    )
    expect(lists.safety).toEqual({
      version: 2,
      meaning: 'm',
      routine: 'r',
      sources: ['paper', 'police'],
    })
    expect(lists.held).toEqual([
      { id: 'paper', locations: [{ host: 'paper.com', path: '/' }] },
      {
        id: 'police',
        locations: [
          { host: 'cityofmadison.com', path: '/feed' },
          { host: 'cityofmadison.com', path: '/police' },
        ],
      },
    ])
    expect(lists.trusted).toEqual([
      {
        id: 'city',
        locations: [
          { host: 'cityofmadison.com', path: '/news' },
          { host: 'maps.cityofmadison.com', path: '/x' },
        ],
      },
      { id: 'odd', locations: [] },
      {
        id: 'police',
        locations: [
          { host: 'cityofmadison.com', path: '/feed' },
          { host: 'cityofmadison.com', path: '/police' },
        ],
      },
    ])
  })

  it('refuses an always-held source it cannot locate, so none is left without its locations', () => {
    expect(() =>
      publishRuleLists({ version: 1, meaning: 'm', routine: 'r', sources: ['unknown'] }, registry),
    ).toThrow(/unknown/)
    expect(() =>
      publishRuleLists({ version: 1, meaning: 'm', routine: 'r', sources: ['odd'] }, registry),
    ).toThrow(/odd/)
  })

  it('copies the routine definition, and stops on one that is missing or empty', () => {
    expect(routineOf({ routine: 'r' })).toBe('r')
    for (const safety of [{}, { routine: '' }, { routine: '  ' }, { routine: 1 }, undefined]) {
      expect(() => routineOf(safety)).toThrow(/routine/)
      expect(() =>
        publishRuleLists({ ...safety, version: 1, meaning: 'm', sources: [] }, registry),
      ).toThrow(/routine/)
    }
  })

  it('copies the pipeline’s lead time, and stops on one that is not a whole number of days', () => {
    expect(minLeadDaysOf({ minLeadDays: 4 })).toBe(4)
    expect(minLeadDaysOf({ minLeadDays: 0 })).toBe(0)
    for (const pipeline of [{}, { minLeadDays: -1 }, { minLeadDays: 2.5 }, { minLeadDays: '4' }]) {
      expect(() => minLeadDaysOf(pipeline)).toThrow(/minLeadDays/)
    }
  })
})
