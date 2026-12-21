import { describe, expect, it } from 'vitest'

import { testAccountId } from '../testing/ids'
import { toChallengeId, toFlowCookieData, toPendingLinkId, toSocialFlow } from './cookieContents'

const flow = { provider: 'google', state: 's', codeVerifier: 'v', nonce: 'n' } as const

describe('the flow cookie', () => {
  it('reads a flow only with every check in it', () => {
    expect(toSocialFlow(flow)).toEqual({ ...flow, linkAccountId: null })
    expect(toSocialFlow({ ...flow, provider: 'apple' })).toBeNull()
    expect(toSocialFlow({ ...flow, state: 1 })).toBeNull()
    expect(toSocialFlow(null)).toBeNull()
  })

  it('keeps the account a link flow was started from, and only a real account id', () => {
    expect(toSocialFlow({ ...flow, linkAccountId: 7 })?.linkAccountId).toBe(testAccountId(7))
    expect(toSocialFlow({ ...flow, linkAccountId: null })?.linkAccountId).toBeNull()
    for (const bad of ['7', 0, -1, 1.5, 2 ** 60, {}]) {
      expect(toSocialFlow({ ...flow, linkAccountId: bad })).toBeNull()
    }
  })

  it('keeps the account as the stored id it always was, so a cookie reads back the same (#1908)', () => {
    const linked = { ...flow, linkAccountId: testAccountId(7) }
    expect(toFlowCookieData(linked)).toEqual({ ...flow, linkAccountId: 7 })
    expect(toSocialFlow({ ...toFlowCookieData(linked) })).toEqual(linked)
    expect(toFlowCookieData({ ...flow, linkAccountId: null })).toEqual({
      ...flow,
      linkAccountId: null,
    })
  })

  it('refuses to keep a link flow for an id no account can have, rather than drop the link', () => {
    expect(() => toFlowCookieData({ ...flow, linkAccountId: 'no-such-account' })).toThrow()
  })
})

describe('the pending-link cookie', () => {
  it('reads a pending link only as a row id, so a flow never reads as one and the other way round', () => {
    expect(toPendingLinkId({ pid: 12 })).toBe(12)
    for (const bad of [{ pid: '12' }, { pid: 0 }, { pid: 1.5 }, { state: 's' }, null]) {
      expect(toPendingLinkId(bad)).toBeNull()
    }
    expect(toSocialFlow({ pid: 12 })).toBeNull()
  })
})

describe('the passkey challenge cookie', () => {
  it('reads the row identifier a challenge cookie carries', () => {
    expect(toChallengeId({ cid: 12 })).toBe(12)
  })

  it.each([null, {}, { cid: '12' }, { cid: 0 }, { cid: -1 }, { cid: 1.5 }, { cid: 2 ** 60 }])(
    'refuses %j',
    (data) => {
      expect(toChallengeId(data)).toBeNull()
    },
  )
})
