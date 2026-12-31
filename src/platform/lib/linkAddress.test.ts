import { describe, expect, it } from 'vitest'

import { isLinkAddress, isSitePath, isWebLinkAddress } from './linkAddress'

describe('the link address rule', () => {
  it('reads a path on the site, and nothing that leaves it while looking like one', () => {
    expect(isSitePath('/events/local')).toBe(true)
    expect(isSitePath('/')).toBe(true)
    for (const address of ['//evil.example', '/\\evil.example', '/a b', 'events', ' /events']) {
      expect(isSitePath(address)).toBe(false)
    }
  })

  it('reads an http(s) address, and no other scheme', () => {
    expect(isWebLinkAddress('https://a.example/x')).toBe(true)
    expect(isWebLinkAddress('HTTP://a.example')).toBe(true)
    for (const address of [
      'javascript:alert(1)',
      'mailto:a@b.example',
      'www.a.example',
      ' https://a.example',
    ]) {
      expect(isWebLinkAddress(address)).toBe(false)
    }
  })

  it('lets either through for a link field, around spaces it trims', () => {
    expect(isLinkAddress(' /events ')).toBe(true)
    expect(isLinkAddress('https://a.example')).toBe(true)
    expect(isLinkAddress('//evil.example')).toBe(false)
  })
})
