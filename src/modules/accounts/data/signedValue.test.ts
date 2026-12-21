import { describe, expect, it } from 'vitest'

import { purposeKey, readSignedValue, signValue } from './signedValue'

const now = new Date('2026-10-27T12:00:00Z')
const later = (ms: number) => new Date(now.getTime() + ms)
const key = purposeKey('payload-secret-for-tests-only-0123456789', 'social-flow')

describe('signValue and readSignedValue', () => {
  it('reads back what it signed, with its expiry', () => {
    const value = signValue({ a: 1 }, key, now, 60_000)
    expect(readSignedValue(value, key, now)).toEqual({ a: 1, exp: now.getTime() + 60_000 })
  })

  it('refuses a value past its expiry', () => {
    const value = signValue({ a: 1 }, key, now, 60_000)
    expect(readSignedValue(value, key, later(60_000))).toBeNull()
  })

  it('refuses a changed value, a changed signature and a value from another purpose', () => {
    const value = signValue({ role: 'resident' }, key, now, 60_000)
    const [body, mac] = value.split('.')
    const forged = Buffer.from(JSON.stringify({ role: 'admin', exp: later(60_000).getTime() }))
    expect(readSignedValue(`${forged.toString('base64url')}.${mac}`, key, now)).toBeNull()
    expect(readSignedValue(`${body}.${mac?.slice(1)}x`, key, now)).toBeNull()
    const other = purposeKey('payload-secret-for-tests-only-0123456789', 'another-purpose')
    expect(readSignedValue(value, other, now)).toBeNull()
  })

  it('refuses anything that isn’t a signed object', () => {
    for (const value of [null, undefined, '', 'abc', 'a.b.c', '.', `${'x'}.`]) {
      expect(readSignedValue(value, key, now)).toBeNull()
    }
  })
})
