import { describe, expect, it } from 'vitest'

import { hashLinkToken, newLinkToken } from './linkToken'
import { parseConfirmationToken } from '../domain/tokenFormat'

describe('newLinkToken', () => {
  it('makes a different 43-character URL-safe token each time, with its hash', () => {
    const first = newLinkToken()
    const second = newLinkToken()
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(first.token).not.toBe(second.token)
    expect(first.tokenHash).toBe(hashLinkToken(first.token))
  })
})

describe('hashLinkToken', () => {
  it('is the SHA-256 in hex, never the token itself', () => {
    const hash = hashLinkToken('abc')
    expect(hash).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('parseConfirmationToken', () => {
  it('accepts a token the site made', () => {
    const { token } = newLinkToken()
    expect(parseConfirmationToken(token)).toBe(token)
  })

  it('refuses anything else', () => {
    for (const value of ['', 'short', `${'a'.repeat(42)}=`, 'a'.repeat(44), 42, null, undefined]) {
      expect(parseConfirmationToken(value)).toBeNull()
    }
  })
})
