import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { addressesWithAccounts, isAwaitingConfirmation, isFirstAccount } from './housekeeping'

/*
 * The exact queries of the hooks' checks (#1902), as the hooks pinned them before they moved here.
 * Payload 3 treats some of these options as defaults today (the Local API overrides access, and
 * `_verified` isn't hidden), so the contract on real Payload passes without them; these pins keep
 * the lookups from quietly depending on those defaults.
 */

/** A request whose Payload answers `count` and `find` as given, recording each call. */
function request(docs: unknown[] = []) {
  const payload = {
    count: vi.fn(async () => ({ totalDocs: 0 })),
    find: vi.fn(async () => ({ docs })),
  }
  return { payload, req: { payload } as unknown as PayloadRequest }
}

describe('the checks’ queries, pinned', () => {
  it('counts every account for the first one, with access bypassed, in the request', async () => {
    const { payload, req } = request()

    expect(await isFirstAccount(req)).toBe(true)
    expect(payload.count).toHaveBeenCalledExactlyOnceWith({
      collection: 'users',
      overrideAccess: true,
      req,
    })
  })

  it('looks the reset address up with access bypassed and hidden fields shown', async () => {
    const { payload, req } = request([{ id: 9, _verified: false }])

    expect(await isAwaitingConfirmation(' Ana@Example.com ', req)).toBe(true)
    expect(payload.find).toHaveBeenCalledExactlyOnceWith({
      collection: 'users',
      where: { email: { equals: 'ana@example.com' } },
      limit: 1,
      depth: 0,
      pagination: false,
      overrideAccess: true,
      showHiddenFields: true,
      req,
    })
  })

  it('asks for every address in one query, its email only, with access bypassed', async () => {
    const { payload, req } = request([{ email: 'resident@example.com' }])

    const kept = await addressesWithAccounts(['resident@example.com', 'sender@example.com'], req)

    expect([...kept]).toEqual(['resident@example.com'])
    expect(payload.find).toHaveBeenCalledExactlyOnceWith({
      collection: 'users',
      where: { email: { in: ['resident@example.com', 'sender@example.com'] } },
      select: { email: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
  })

  it('asks nothing for no addresses', async () => {
    const { payload, req } = request()

    expect((await addressesWithAccounts([], req)).size).toBe(0)
    expect(payload.find).not.toHaveBeenCalled()
  })
})
