import type { CollectionAfterChangeHook, CollectionConfig, PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { createOAuthClients } from './oauthClients'
import { createOAuthTokens } from './oauthTokens'

/**
 * The hooks that revoke and delete sign-ins (#1501, #1936): when each asks the store, for whom, and
 * always for the save's own request. The statement the store makes, with the flag that stops the
 * token hook, is `data/oauth/revocations.test.ts`; what the rows are afterwards is the store
 * contract's (`testing/oauthRevocationContract.ts`).
 */

const setup = (context: Record<string, unknown> = {}) => {
  const req = { context } as unknown as PayloadRequest
  const revokeUnrevoked = vi.fn(async () => undefined)
  const deleteAllOfClient = vi.fn(async () => undefined)
  const revocationsFor = vi.fn(() => ({ revokeUnrevoked, deleteAllOfClient }))
  const clients = createOAuthClients({
    clientIds: { newClientId: () => 'mcp_new' },
    revocationsFor,
  })
  const tokens = createOAuthTokens(revocationsFor)
  return { req, revokeUnrevoked, deleteAllOfClient, revocationsFor, clients, tokens }
}
const run = async (collection: CollectionConfig, args: Record<string, unknown>) => {
  const hook: CollectionAfterChangeHook | undefined = collection.hooks?.afterChange?.[0]
  if (!hook) throw new Error('no afterChange hook')
  return hook(args as never)
}
const AT = '2026-01-01T00:00:00.000Z'

describe('a client saved in Admin', () => {
  const move = (s: ReturnType<typeof setup>, operation: string, before: unknown, after: unknown) =>
    run(s.clients, {
      doc: { id: 7, agent: after },
      previousDoc: { agent: before },
      operation,
      req: s.req,
    })

  it('moved to another agent account ends its tokens, inside that request', async () => {
    const s = setup()
    const before = Date.now()
    await move(s, 'update', 1, 2)
    expect(s.revocationsFor.mock.calls).toEqual([[s.req]])
    expect(s.revokeUnrevoked.mock.calls).toEqual([[{ clientRecord: '7' }, expect.any(Date)]])
    const [, at] = s.revokeUnrevoked.mock.calls[0] as unknown as [unknown, Date]
    expect(at.getTime()).toBeGreaterThanOrEqual(before)
    expect(at.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('that keeps its agent account ends nothing, as an id or a loaded account', async () => {
    const s = setup()
    await move(s, 'update', 1, 1)
    await move(s, 'update', { id: 1 }, 1)
    expect(s.revokeUnrevoked).not.toHaveBeenCalled()
  })

  it('for the first time ends nothing', async () => {
    const s = setup()
    await move(s, 'create', undefined, 2)
    expect(s.revokeUnrevoked).not.toHaveBeenCalled()
  })
})

describe('a token saved in Admin', () => {
  it('revoked ends its family at that moment, inside that request', async () => {
    const s = setup()
    await run(s.tokens, { doc: { family: 'f', revokedAt: AT }, previousDoc: {}, req: s.req })
    expect(s.revocationsFor.mock.calls).toEqual([[s.req]])
    expect(s.revokeUnrevoked.mock.calls).toEqual([[{ family: 'f' }, new Date(AT)]])
  })

  it('revoked as part of a revocation does not start another', async () => {
    const s = setup({ revokingOAuthFamily: true })
    await run(s.tokens, { doc: { family: 'f', revokedAt: AT }, previousDoc: {}, req: s.req })
    expect(s.revokeUnrevoked).not.toHaveBeenCalled()
  })

  it('not revoked, or revoked before, ends nothing', async () => {
    const s = setup()
    await run(s.tokens, { doc: { family: 'f' }, previousDoc: {}, req: s.req })
    await run(s.tokens, {
      doc: { family: 'f', revokedAt: AT },
      previousDoc: { revokedAt: AT },
      req: s.req,
    })
    expect(s.revokeUnrevoked).not.toHaveBeenCalled()
  })
})

describe('a client’s own row', () => {
  it('about to be deleted takes its sign-ins with it, inside that request', async () => {
    const s = setup()
    await s.clients.hooks?.beforeDelete?.[0]?.({ id: 7, req: s.req } as never)
    expect(s.revocationsFor.mock.calls).toEqual([[s.req]])
    expect(s.deleteAllOfClient.mock.calls).toEqual([['7']])
  })

  it('gets its public id from the server when it is made, and keeps it', async () => {
    const giveId = setup().clients.hooks?.beforeValidate?.[0]
    const sent = { name: 'Tool', clientId: 'mcp_chosen-by-the-caller' }
    expect(await giveId?.({ data: sent, operation: 'create' } as never)).toEqual({
      name: 'Tool',
      clientId: 'mcp_new',
    })
    const originalDoc = { clientId: 'mcp_first' }
    expect(await giveId?.({ data: sent, operation: 'update', originalDoc } as never)).toEqual({
      name: 'Tool',
      clientId: 'mcp_first',
    })
  })
})
