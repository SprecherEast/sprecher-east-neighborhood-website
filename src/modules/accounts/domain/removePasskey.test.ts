import { describe, expect, it } from 'vitest'

import { MAX_ITEM_ID_LENGTH } from '@/platform/lib/itemId'

import { testAccountId, testPasskeyId } from '../testing/ids'
import { removePasskeySchema, toPasskeyListItem } from './removePasskey'
import type { StoredPasskey } from './passkeys'

describe('removePasskeySchema: the input is only the passkey’s id', () => {
  it('accepts the id as the list gave it, as text (#1908)', () => {
    const passkeyId = testPasskeyId(12)
    expect(removePasskeySchema.parse({ passkeyId })).toEqual({ passkeyId })
  })

  it('accepts an id as long as the kernel allows, and refuses a longer one (#1908)', () => {
    const longest = '9'.repeat(MAX_ITEM_ID_LENGTH)
    expect(removePasskeySchema.safeParse({ passkeyId: longest }).success).toBe(true)
    expect(removePasskeySchema.safeParse({ passkeyId: `${longest}9` }).success).toBe(false)
  })

  it('drops anything else the caller adds, such as an account', () => {
    const passkeyId = testPasskeyId(12)
    expect(removePasskeySchema.parse({ passkeyId, accountId: testAccountId(8) })).toEqual({
      passkeyId,
    })
  })

  it.each([
    ['nothing', undefined],
    ['text', 'hello'],
    ['no id', {}],
    ['an empty id', { passkeyId: '' }],
    ['an id as a number', { passkeyId: 12 }],
    ['an object for an id', { passkeyId: { $ne: 0 } }],
    ['a list for an id', { passkeyId: ['12'] }],
  ])('refuses %s', (_name, input) => {
    expect(removePasskeySchema.safeParse(input).success).toBe(false)
  })
})

describe('toPasskeyListItem: only what the list shows', () => {
  const stored: StoredPasskey = {
    id: testPasskeyId(12),
    accountId: testAccountId(7),
    credentialId: 'secret-credential',
    publicKey: 'secret-key',
    counter: 4,
    transports: ['internal'],
    deviceType: 'multiDevice',
    backedUp: true,
    label: 'My phone',
    addedAt: new Date('2026-11-03T15:00:00.000Z'),
    lastUsedAt: new Date('2026-11-05T15:00:00.000Z'),
  }

  it('keeps the id, the label and the two times as text', () => {
    expect(toPasskeyListItem(stored)).toEqual({
      id: testPasskeyId(12),
      label: 'My phone',
      addedAt: '2026-11-03T15:00:00.000Z',
      lastUsedAt: '2026-11-05T15:00:00.000Z',
    })
  })

  it('says null for a passkey that was never used', () => {
    expect(toPasskeyListItem({ ...stored, lastUsedAt: null }).lastUsedAt).toBeNull()
  })
})
