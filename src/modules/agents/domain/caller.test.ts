import { describe, expect, it } from 'vitest'

import { type Caller, isOwnersConnection } from './caller'

/*
 * The owner's connection (#1659): only an OAuth credential holding `publish` acts on his word. An
 * API key never does, whatever its scopes, and neither does a caller with no recorded credential.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }

describe('isOwnersConnection', () => {
  it('accepts an OAuth credential holding publish', () => {
    expect(isOwnersConnection(OWNER)).toBe(true)
  })

  it.each([
    ['no caller', null],
    ['an API key holding publish', { ...OWNER, credential: 'key' as const }],
    ['no recorded credential', { ...OWNER, credential: null }],
    ['OAuth without publish', { ...OWNER, scopes: ['read', 'suggest', 'runs'] as const }],
    ['OAuth with no scopes', { ...OWNER, scopes: [] }],
  ])('refuses %s', (_, caller) => {
    expect(isOwnersConnection(caller)).toBe(false)
  })
})
