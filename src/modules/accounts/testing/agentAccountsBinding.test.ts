import type * as PayloadModule from 'payload'
import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { agentAccounts, findAgentUser } from '../cms'

/*
 * The agent accounts as `cms.ts`, Payload's composition root, binds them (#1928): each read runs on
 * the Payload it is given and the site's own is never asked for. What they answer on a real store
 * is `data/agentAccounts.payload.test.ts`; `server.ts`'s binding is in `composition.test.ts`.
 */

const getPayload = vi.hoisted(() => vi.fn())
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importOriginal) => ({
  ...(await importOriginal<typeof PayloadModule>()),
  getPayload,
}))

const stored = { id: 7, name: 'scout', role: 'agent', email: 'scout@example.com' }
const askedPayload = () => ({
  findByID: vi.fn(async (_: { req?: unknown }) => stored),
  logger: { error: vi.fn() },
})

describe('the agent accounts, as cms.ts binds them (#1928)', () => {
  it("reads an account inside the CMS's own request, and answers the reference alone", async () => {
    const payload = askedPayload()
    const req = { payload } as unknown as PayloadRequest

    expect(await agentAccounts(req).find('7')).toEqual({ id: '7', name: 'scout', isAgent: true })
    expect(payload.findByID.mock.calls.map(([args]) => args.req)).toEqual([req])
    expect(getPayload).not.toHaveBeenCalled()
  })

  it('reads the stored agent user on the Payload it is given', async () => {
    const payload = askedPayload()

    expect(await findAgentUser(payload as never, '7')).toBe(stored)
    expect(payload.findByID).toHaveBeenCalledOnce()
    expect(getPayload).not.toHaveBeenCalled()
  })
})
