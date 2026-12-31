import { describe, expect, it } from 'vitest'

import { HOLD } from './publishRule'
import { decide } from './publishRule.fixtures'
import { ALWAYS_HELD_SOURCES, TRUSTED_SOURCES } from './publishRule.generated'

/**
 * The publish rule's source locations (#1502): a link at an always-held source's location is held
 * whatever source the item names; a trusted source's link must sit, read plainly, within its own
 * locations, since sources share hosts.
 */

describe('source locations', () => {
  it('holds a link under an always-held source’s location, whatever source the item names', () => {
    for (const sourceUrl of [
      'https://www.cityofmadison.com/police/incident-reports/2026-11-19/armed-carjacking',
      'https://cityofmadison.com/Police/Incident-Reports/1',
      'https://www.cityofmadison.com/feed/incident-reports',
      'https://www.cityofmadison.com/news/%2e%2e/police/incident-reports/1',
      'https://www.cityofmadison.com:8443/police/incident-reports/x',
    ]) {
      for (const externalId of ['city-news:1', 'city-streets-holiday-collection:1']) {
        expect(decide({ externalId, sourceUrl })).toEqual({
          publish: false,
          reasons: [HOLD.alwaysHeld],
        })
      }
    }
  })

  it('binds each trusted source to its own location, not to the whole host it shares', () => {
    const elsewhere = [
      ['city-news:1', 'https://www.cityofmadison.com/parks/events/2027-01-22/x'],
      ['city-streets-holiday-collection:1', 'https://www.cityofmadison.com/news/2026-12-01/x'],
      ['city-news:1', 'https://www.cityofmadison.com/newsletter/x'],
      ['city-news:1', 'https://www.cityofmadison.com/'],
    ]
    for (const [externalId, sourceUrl] of elsewhere) {
      expect(decide({ externalId, sourceUrl }).reasons).toEqual([HOLD.offSite])
    }
    const own = { externalId: 'city-news:1', sourceUrl: 'https://cityofmadison.com/News/2026/x' }
    expect(decide(own).publish).toBe(true)
  })

  it('keeps a draft when the link could point somewhere else once the site reads it', () => {
    for (const sourceUrl of [
      'https://www.cityofmadison.com:8443/news/x',
      'https://www.cityofmadison.com/news%2F..%2Fpolice/incident-reports/1',
      'https://www.cityofmadison.com/news/%252e%252e/police/1',
      'https://www.cityofmadison.com/news/..%5Cpolice/1',
      'https://www.cityofmadison.com/news/..;/police/incident-reports/1',
      'https://www.cityofmadison.com/news/..%3B/police/1',
      'https://www.cityofmadison.com/news;x/2026/x',
      'https://evil.example@www.cityofmadison.com/news/x',
      'https://user:pass@www.cityofmadison.com/news/x',
      'http://cityofmadison.com/news/x',
    ]) {
      expect(decide({ externalId: 'city-news:1', sourceUrl }).publish).toBe(false)
    }
    const held = 'https://www.cityofmadison.com/news/..;/police/incident-reports/1'
    expect(decide({ externalId: 'city-news:1', sourceUrl: held }).reasons).toEqual([
      HOLD.alwaysHeld,
    ])
  })
  it('holds every link at every always-held location, under any trusted source’s name', () => {
    for (const { locations } of ALWAYS_HELD_SOURCES) {
      for (const { host, path } of locations) {
        for (const { id } of TRUSTED_SOURCES) {
          const decision = decide({ externalId: `${id}:1`, sourceUrl: `https://${host}${path}/1` })
          expect(decision.reasons).toContain(HOLD.alwaysHeld)
        }
      }
    }
  })
})

describe('a source that waits for the owner', () => {
  const GRANTS = 'https://www.cityofmadison.com/dpced/planning/neighborhoods/grants'

  it('holds the City’s neighborhood grants, under its own name or another source’s', () => {
    for (const externalId of ['city-neighborhood-grants:1', 'city-news:1']) {
      expect(decide({ externalId, sourceUrl: GRANTS })).toEqual({
        publish: false,
        reasons: [HOLD.alwaysHeld],
      })
    }
  })

  it('is on the always-held list and never on the trusted list', () => {
    const held = ALWAYS_HELD_SOURCES.map(({ id }) => id)
    expect(held).toContain('city-neighborhood-grants')
    expect(TRUSTED_SOURCES.filter(({ id }) => held.includes(id))).toEqual([])
  })
})
