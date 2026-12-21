import type * as PayloadModule from 'payload'
import type {
  CollectionAfterDeleteHook,
  CollectionAfterOperationHook,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeOperationHook,
  PayloadRequest,
  TaskHandler,
} from 'payload'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import {
  keepAccountEmails,
  Passkeys,
  passkeyChallengeRetentionTask,
  socialLinkRetentionTask,
  Users,
} from '../cms'
import { accountsAdapter } from '../data/adapter'
import { toEmailWhen } from '../data/emailWhen'

/*
 * The composition root's hook binding (#1901, #1902), as Contact forms' is (#1881): `cms.ts` builds
 * the notes' stores and the checks and clean-up from the hook's or task's own request, so every
 * read and delete goes through `req.payload` with `req` passed on (its transaction), the note goes
 * out through that Payload, and the site's own Payload is never asked for. The hook, use-case and
 * contract tests prove what they do; this proves where they read, delete and send, and that they
 * get only the members the port names. It sits here because a `cms/` file may not import the entry
 * file.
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

/** What a database call is given: the request it runs in, and for a delete the collection. */
type Query = { req?: unknown; collection?: string }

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
    db: { ...db, deleteMany: vi.fn(async (_: Query) => undefined) },
    count: vi.fn(async (_: Query) => ({ totalDocs: 0 })),
    find: vi.fn(async (_: Query) => ({ docs: [{ email: 'ada@example.com', _verified: false }] })),
    sendEmail: vi.fn(async () => undefined),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  }
  const req = { payload, transactionID: 'the-hook-transaction', context: {} }
  return { db: payload.db, payload, req: req as unknown as PayloadRequest }
}

/** Every database call this request's Payload got, each with the request it was given. */
const readsOf = ({ db }: ReturnType<typeof hookRequest>) =>
  [...db.findOne.mock.calls, ...db.count.mock.calls, ...db.find.mock.calls].map(
    ([args]) => args.req,
  )

const resetNote = () => Users.hooks?.afterOperation?.[0] as CollectionAfterOperationHook
const removedNote = () => Passkeys.hooks?.afterDelete?.[0] as CollectionAfterDeleteHook

/** Runs the note hook after a password reset on `hook`'s own request, handing it `result`. */
const afterReset = (hook: ReturnType<typeof hookRequest>, result: object) =>
  resetNote()({
    args: {} as never,
    collection: {} as never,
    operation: 'resetPassword',
    req: hook.req,
    result: result as never,
  })

beforeEach(() => {
  getPayload.mockReset()
})

describe("the CMS hooks' notes, as cms.ts binds them (#1901)", () => {
  it("after a password reset, reads the account, its Google link and passkeys in the hook's own request, and mails through its Payload", async () => {
    const hook = hookRequest()
    const result = { token: 't', user: { id: ADA } }

    const returned = await afterReset(hook, result)

    expect(returned).toBe(result)
    expect(hook.db.findOne).toHaveBeenCalledOnce()
    expect(hook.db.count).toHaveBeenCalledOnce()
    expect(hook.db.find).toHaveBeenCalledOnce()
    expect(readsOf(hook)).toEqual([hook.req, hook.req, hook.req])
    expect(hook.payload.sendEmail).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ to: 'ada@example.com', subject: 'Your password was reset' }),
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
      expect.objectContaining({
        to: 'ada@example.com',
        subject: 'A passkey was removed from your account',
      }),
    )
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("logs a failed read on the hook's own logger, by class name only, and still hands back the reset's result", async () => {
    const hook = hookRequest()
    hook.db.findOne.mockRejectedValueOnce(new TypeError('ada@example.com'))
    const result = { token: 't', user: { id: ADA } }

    const returned = await afterReset(hook, result)

    expect(returned).toBe(result)
    expect(hook.payload.logger.error).toHaveBeenCalledExactlyOnceWith(
      'Password reset note failed (TypeError)',
    )
    expect(hook.payload.sendEmail).not.toHaveBeenCalled()
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("dates a note by the server's own clock, read anew each time a hook runs (#1904)", async () => {
    const expectNoteDated = async (at: Date) => {
      const hook = hookRequest()
      await afterReset(hook, { token: 't', user: { id: ADA } })
      expect(hook.payload.sendEmail).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ text: expect.stringContaining(toEmailWhen(at)) }),
      )
    }
    vi.useFakeTimers({ now: new Date('2026-12-05T12:00:00.000Z'), toFake: ['Date'] })
    onTestFinished(() => {
      vi.useRealTimers()
    })
    await expectNoteDated(new Date())
    // a day and a half on: a time read once and kept would still say the first moment
    vi.setSystemTime(Date.now() + 36 * 3_600_000)
    await expectNoteDated(new Date())
  })

  it('hands the notes only the reading members the port names, so no write is reachable', () => {
    const stores = accountsAdapter.hooksFor(hookRequest().req)
    expect(Object.keys(stores).sort()).toEqual(['accounts', 'notes', 'passkeys', 'providerLinks'])
    expect(Object.keys(stores.accounts)).toEqual(['emailOf'])
    expect(Object.keys(stores.passkeys)).toEqual(['listFor'])
    expect(Object.keys(stores.providerLinks)).toEqual(['isLinked'])
    expect(Object.keys(stores.notes)).toEqual(['passkeyRemoved', 'passwordReset'])
  })
})

/** Every call this request's Payload got from the checks and clean-up, each with its request. */
const housekeepingCallsOf = ({ payload }: ReturnType<typeof hookRequest>) =>
  [
    ...payload.count.mock.calls,
    ...payload.find.mock.calls,
    ...payload.db.count.mock.calls,
    ...payload.db.deleteMany.mock.calls,
  ].map(([args]) => args.req)

const firstAdmin = () => Users.hooks?.beforeChange?.[0] as CollectionBeforeChangeHook
const forgetPasskeys = () => Users.hooks?.beforeDelete?.[0] as CollectionBeforeDeleteHook
const noResetEmail = () => Users.hooks?.beforeOperation?.[1] as CollectionBeforeOperationHook

describe("the CMS hooks' and retention tasks' checks and clean-up, as cms.ts binds them (#1902)", () => {
  it("counts the accounts for the first admin in the hook's own request", async () => {
    const hook = hookRequest()
    const data = { email: 'first@example.com' }

    const made = await firstAdmin()({
      collection: {} as never,
      context: {},
      data,
      operation: 'create',
      req: hook.req,
    })

    expect(made).toEqual({ ...data, role: 'admin' })
    expect(housekeepingCallsOf(hook)).toEqual([hook.req])
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("looks the address up for a reset in the hook's own request, and turns the email off", async () => {
    const hook = hookRequest()
    const args = { data: { email: 'ada@example.com' }, req: hook.req }

    const result = await noResetEmail()({
      args,
      collection: {} as never,
      context: {},
      operation: 'forgotPassword',
      req: hook.req,
    } as never)

    expect(result).toEqual({ ...args, disableEmail: true })
    expect(housekeepingCallsOf(hook)).toEqual([hook.req])
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("deletes the account's passkeys and challenges in the delete's own request", async () => {
    const hook = hookRequest()

    await forgetPasskeys()({ collection: {} as never, context: {}, id: ADA, req: hook.req })

    expect(hook.payload.db.deleteMany.mock.calls.map(([args]) => args)).toEqual([
      { collection: 'passkeys', where: { account: { equals: ADA } }, req: hook.req },
      { collection: 'passkey-challenges', where: { account: { equals: ADA } }, req: hook.req },
    ])
    expect(getPayload).not.toHaveBeenCalled()
  })

  it("keeps account addresses and sweeps expired rows in the task's own request", async () => {
    const hook = hookRequest()
    hook.payload.db.count.mockResolvedValue({ totalDocs: 2 })

    expect([...(await keepAccountEmails(hook.req)(['ada@example.com']))]).toEqual([
      'ada@example.com',
    ])
    for (const task of [passkeyChallengeRetentionTask, socialLinkRetentionTask]) {
      const handler = task.handler as TaskHandler<never>
      expect(await handler({ req: hook.req } as never)).toEqual({ output: { deleted: 2 } })
    }

    expect(housekeepingCallsOf(hook).every((req) => req === hook.req)).toBe(true)
    expect(hook.payload.db.deleteMany.mock.calls.map(([args]) => args.collection)).toEqual([
      'passkey-challenges',
      'social-link-requests',
    ])
    expect(getPayload).not.toHaveBeenCalled()
  })

  it('issues no delete when nothing expired', async () => {
    const hook = hookRequest()
    hook.payload.db.count.mockResolvedValue({ totalDocs: 0 })

    for (const task of [passkeyChallengeRetentionTask, socialLinkRetentionTask]) {
      const handler = task.handler as TaskHandler<never>
      expect(await handler({ req: hook.req } as never)).toEqual({ output: { deleted: 0 } })
    }

    expect(hook.payload.db.count).toHaveBeenCalledTimes(2)
    expect(hook.payload.db.deleteMany).not.toHaveBeenCalled()
  })

  it('gives the checks and clean-up only the members the port names', () => {
    const housekeeping = accountsAdapter.housekeepingFor(hookRequest().req)
    expect(Object.keys(housekeeping).sort()).toEqual([
      'addressesWithAccounts',
      'deleteExpiredChallenges',
      'deleteExpiredLinkRequests',
      'forgetPasskeysOf',
      'isAwaitingConfirmation',
      'isFirstAccount',
    ])
  })
})

describe("Payload's reset and confirmation emails, as cms.ts binds them (#2107)", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const auth = () => (typeof Users.auth === 'object' ? Users.auth : undefined)
  // Payload passes the request and the account too; the email reads only the token
  const TOKEN = '0123456789abcdef0123456789abcdef01234567'
  const forToken = { token: TOKEN } as never

  it("sends the adapter's reset email, whose link opens the site's reset page, not the admin", async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    const forgot = auth()?.forgotPassword
    const email = accountsAdapter.linkEmails.reset(TOKEN)

    expect(await forgot?.generateEmailHTML?.(forToken)).toBe(email.html)
    expect(await forgot?.generateEmailSubject?.(forToken)).toBe(email.subject)
    expect(email.html).toContain(`href="https://sprechereast.com/reset-password?token=${TOKEN}"`)
    expect(email.html).not.toContain('/admin')
  })

  it("sends the adapter's confirmation email, whose link opens the site's verify page, not the admin", async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://sprechereast.com')
    const verify = auth()?.verify
    const settings = typeof verify === 'object' ? verify : undefined
    const email = accountsAdapter.linkEmails.confirm(TOKEN)

    expect(await settings?.generateEmailHTML?.(forToken)).toBe(email.html)
    expect(await settings?.generateEmailSubject?.(forToken)).toBe(email.subject)
    expect(email.html).toContain(`href="https://sprechereast.com/verify-account?token=${TOKEN}"`)
    expect(email.html).not.toContain('/admin')
  })
})
