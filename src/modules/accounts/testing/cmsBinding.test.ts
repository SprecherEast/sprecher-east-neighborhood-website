import type * as PayloadModule from 'payload'
import type {
  CollectionAfterDeleteHook,
  CollectionAfterOperationHook,
  PayloadRequest,
} from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Passkeys, Users } from '../cms'
import { accountsAdapter } from '../data/adapter'

/*
 * The composition root's hook binding (#1901), as Contact forms' is (#1881): `cms.ts` builds the
 * notes' stores from the hook's own request, so every read goes through `req.payload` with `req`
 * passed on (its transaction), the note goes out through that Payload, and the site's own Payload
 * is never asked for. The hook and use-case tests prove what the notes say; this proves where they
 * read and send, and that they get only the stores' reading members. It sits here because a `cms/`
 * file may not import the entry file.
 */

// The site's Payload: never loaded while a hook runs, so any call here is a hook leaving its request
const getPayload = vi.hoisted(() => vi.fn())
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importOriginal) => ({
  ...(await importOriginal<typeof PayloadModule>()),
  getPayload,
}))

const ADA = 7
const WHEN = '2026-12-01T10:00:00.000Z'

/** What a database call is given; only the request it runs in matters here. */
type Query = { req?: unknown }

/** A hook's own request on a Payload of its own, which answers as the stored rows would. */
function hookRequest() {
  const db = {
    findOne: vi.fn(async (_: Query) => ({ id: ADA, email: 'ada@example.com' })),
    count: vi.fn(async (_: Query) => ({ totalDocs: 1 })),
    find: vi.fn(async (_: Query) => ({
      docs: [{ id: 3, account: ADA, label: 'Work laptop', createdAt: WHEN, deviceType: 'x' }],
    })),
  }
  const payload = {
    db,
    sendEmail: vi.fn(async () => undefined),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  }
  const req = { payload, transactionID: 'the-hook-transaction', context: {} }
  return { db, payload, req: req as unknown as PayloadRequest }
}

/** Every database call this request's Payload got, each with the request it was given. */
const readsOf = ({ db }: ReturnType<typeof hookRequest>) =>
  [...db.findOne.mock.calls, ...db.count.mock.calls, ...db.find.mock.calls].map(
    ([args]) => args.req,
  )

const resetNote = () => Users.hooks?.afterOperation?.[0] as CollectionAfterOperationHook
const removedNote = () => Passkeys.hooks?.afterDelete?.[0] as CollectionAfterDeleteHook

beforeEach(() => {
  getPayload.mockReset()
})

describe("the CMS hooks' notes, as cms.ts binds them (#1901)", () => {
  it("after a password reset, reads the account, its Google link and passkeys in the hook's own request, and mails through its Payload", async () => {
    const hook = hookRequest()
    const result = { token: 't', user: { id: ADA } }

    const returned = await resetNote()({
      args: {} as never,
      collection: {} as never,
      operation: 'resetPassword',
      req: hook.req,
      result: result as never,
    })

    expect(returned).toBe(result)
    expect(hook.db.findOne).toHaveBeenCalledOnce()
    expect(hook.db.count).toHaveBeenCalledOnce()
    expect(hook.db.find).toHaveBeenCalledOnce()
    expect(readsOf(hook)).toEqual([hook.req, hook.req, hook.req])
    expect(hook.payload.sendEmail).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ to: 'ada@example.com' }),
    )
    expect(hook.payload.logger.error).not.toHaveBeenCalled()
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("after an admin deletes a passkey, reads the address in the hook's own request and mails through its Payload", async () => {
    const hook = hookRequest()

    await removedNote()({
      collection: {} as never,
      context: {},
      doc: { id: 3, account: ADA, label: 'Work laptop' },
      id: 3,
      req: hook.req,
    })

    expect(readsOf(hook)).toEqual([hook.req])
    expect(hook.payload.sendEmail).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ to: 'ada@example.com' }),
    )
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("logs a failed read on the hook's own logger, by class name only, and still hands back the reset's result", async () => {
    const hook = hookRequest()
    hook.db.findOne.mockRejectedValueOnce(new TypeError('ada@example.com'))
    const result = { token: 't', user: { id: ADA } }

    const returned = await resetNote()({
      args: {} as never,
      collection: {} as never,
      operation: 'resetPassword',
      req: hook.req,
      result: result as never,
    })

    expect(returned).toBe(result)
    expect(hook.payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      'Password reset note failed (TypeError)',
    )
    expect(hook.payload.sendEmail).not.toHaveBeenCalled()
    expect(getPayload).not.toHaveBeenCalled()
  })

  it('hands the notes only the reading members the port names, so no write is reachable', () => {
    const stores = accountsAdapter.hooksFor(hookRequest().req)
    expect(Object.keys(stores).sort()).toEqual(['accounts', 'emails', 'passkeys', 'providerLinks'])
    expect(Object.keys(stores.accounts)).toEqual(['emailOf'])
    expect(Object.keys(stores.passkeys)).toEqual(['listFor'])
    expect(Object.keys(stores.providerLinks)).toEqual(['isLinked'])
    expect(Object.keys(stores.emails)).toEqual(['send'])
  })
})
