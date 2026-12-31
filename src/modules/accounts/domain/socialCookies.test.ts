import { describe, expect, it } from 'vitest'

import { hostCookieName } from './socialCookies'

describe('hostCookieName', () => {
  it('prefixes the name only where cookies are Secure', () => {
    expect(hostCookieName('flow', true)).toBe('__Host-flow')
    expect(hostCookieName('flow', false)).toBe('flow')
  })
})
