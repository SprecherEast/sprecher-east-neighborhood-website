import { describe, expect, it } from 'vitest'

import { isOnSite } from './autoPublish'

/* Which full addresses are on the site's own host, for the publisher to judge as its own (#1977). */

describe('isOnSite', () => {
  it.each([
    'https://site.example/events/local',
    'https://www.site.example/posts/x',
    'http://site.example/',
    'https://SITE.example/a',
  ])('finds %s on the site’s own host', (address) => {
    expect(isOnSite('https://site.example', address)).toBe(true)
    expect(isOnSite('https://www.site.example', address)).toBe(true)
  })

  it.each([
    'https://other.example/',
    'https://site.example.evil.example/',
    'https://shop.site.example/',
    'https://site.example:8443/',
    'mailto:hi@site.example',
  ])('finds %s elsewhere', (address) => {
    expect(isOnSite('https://site.example', address)).toBe(false)
  })

  it('finds nothing on a site whose own address is no web address', () => {
    expect(isOnSite('site.example', 'https://site.example/')).toBe(false)
  })
})
