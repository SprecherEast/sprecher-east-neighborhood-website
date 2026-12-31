import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { agentsAdapter } from '../adapter'

/**
 * What an admin's change does to a client's credentials, as the adapter binds it to a hook's request
 * (#1501, #1936): Payload's own update and delete, so the collection's hooks see each row, inside that
 * request.
 * What the rows are afterwards is the store contract's (`testing/oauthRevocationContract.ts`).
 */

const setup = () => {
  const update = vi.fn().mockResolvedValue({ docs: [] })
  const remove = vi.fn().mockResolvedValue({ docs: [] })
  const req = { payload: { update, delete: remove }, context: {} } as unknown as PayloadRequest
  return { req, update, remove, revocations: agentsAdapter.revocationsFor(req) }
}
const AT = '2026-01-01T00:00:00.000Z'

describe('the revocations of one request', () => {
  it.each([
    [{ family: 'f' }, { family: { equals: 'f' } }],
    [{ clientRecord: '7' }, { client: { equals: 7 } }],
  ])('revoke only what is not revoked yet of %o, with the flag that stops the token hook', async (which, rows) => {
    const { req, update, revocations } = setup()
    await revocations.revokeUnrevoked(which, new Date(AT))
    expect(update.mock.calls).toEqual([
      [
        {
          collection: 'oauth-tokens',
          where: { ...rows, revokedAt: { exists: false } },
          data: { revokedAt: AT },
          overrideAccess: true,
          req,
          context: { revokingOAuthFamily: true },
        },
      ],
    ])
    expect(update.mock.calls[0]?.[0].req).toBe(req)
  })

  it('delete every token of the client named, and nothing else, inside that request', async () => {
    const { req, remove, revocations } = setup()
    await revocations.deleteAllOfClient('7')
    expect(remove.mock.calls).toEqual([
      [{ collection: 'oauth-tokens', where: { client: { equals: 7 } }, overrideAccess: true, req }],
    ])
    expect(remove.mock.calls[0]?.[0].req).toBe(req)
  })

  it('write nothing for an id that is no stored one, rather than asking without it', async () => {
    const { update, remove, revocations } = setup()
    for (const clientRecord of ['', '0', 'abc', '-7', '7.5']) {
      await revocations.revokeUnrevoked({ clientRecord }, new Date(AT))
      await revocations.deleteAllOfClient(clientRecord)
    }
    expect(update).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })
})
