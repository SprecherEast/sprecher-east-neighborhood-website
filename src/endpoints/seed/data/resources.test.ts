import { describe, expect, it } from 'vitest'

import { resourceItems } from './resources'

const byTitle = (pattern: RegExp) => resourceItems.find((item) => pattern.test(item.title))

describe('seeded resources: facts a neighbor relies on', () => {
  it('names the county supervisor for District 16, not another district', () => {
    const county = byTitle(/Dane County/)

    expect(county?.title).toContain('District 16')
    expect(county?.title).toContain('Obieze')
    expect(county?.url).toBe('https://board.danecounty.gov/Supervisors/Detail/16')
    expect(resourceItems.some((item) => /District 37/.test(item.title))).toBe(false)
  })

  it('tells neighbors county districts are not the same as alder districts', () => {
    expect(byTitle(/Dane County/)?.description).toMatch(/separate from Madison.s alder districts/)
  })

  it('uses the phone numbers the city lists', () => {
    expect(byTitle(/Elvehjem Elementary/)?.phone).toBe('(608) 204-1400')
    expect(byTitle(/East District/)?.phone).toBe('(608) 266-4887')
  })

  it('lists no old county board address', () => {
    const hosts = resourceItems.flatMap((item) => (item.url ? [new URL(item.url).hostname] : []))

    expect(hosts).not.toContain('board.countyofdane.com')
  })

  // The live records get the same addresses from the `resource_links` migration (#2207)
  it.each([
    ['Door Creek Park', 'https://www.cityofmadison.com/parks/find-a-park/door-creek'],
    ['Elvehjem Sanctuary', 'https://www.cityofmadison.com/parks/find-a-park/elvehjem-sanctuary'],
    ['Pinney Branch', 'https://www.madisonpubliclibrary.org/locations/pinney-library'],
    ['Recycling & Trash', 'https://www.cityofmadison.com/streets/trash-recycling'],
    [
      'Neighborhood Associations',
      'https://www.cityofmadison.com/dpced/planning/neighborhoods/organizations',
    ],
  ])('links %s to its own page', (title, url) => {
    expect(byTitle(new RegExp(title))?.url).toBe(url)
  })
})
