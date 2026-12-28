import type { Payload, PayloadRequest } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { nextWebRequest } from '@/platform/service/next'
import { toItemId } from '@/platform/payload/storedId'
import {
  type Account,
  bootPayload,
  createAccount,
  requestAs,
} from '@/platform/payload/testing/inMemoryPayload'

import type { AccountsRequestAdapter } from '../domain/ports'
import { describeAgentAccountsContract } from '../testing/contract/agentAccounts'
import { idsNamingNothing } from '../testing/ids'

/*
 * What Accounts supplies of agent accounts (#1928), on the users collection in in-memory SQLite,
 * through the adapter as `cms.ts` and `server.ts` bind it. The reader for the cores answers an
 * account's id, name and whether it is an agent's, never its email address or another field,
 * whoever asks; the stored user, for Payload's own side, is answered only while its account is
 * still an agent's.
 */

vi.mock('server-only', () => ({}))

let payload: Payload
let adapter: AccountsRequestAdapter<PayloadRequest>
let agent: Account
let unnamedAgent: Account
let editor: Account
let admin: Account
let gone: Account

/** Boots the site once for the file, with the accounts every case reads. */
let seeded: Promise<void> | undefined
const seedOnce = () => (seeded ??= seed())

async function seed() {
  payload = (await bootPayload()).payload
  adapter = (await import('./adapter')).accountsAdapter
  admin = await createAccount(payload, 'admin', 'ana')
  editor = await createAccount(payload, 'editor', 'ben')
  agent = await createAccount(payload, 'agent', 'scout')
  unnamedAgent = await createAccount(payload, 'agent', 'unnamed')
  await payload.db.updateOne({ collection: 'users', id: unnamedAgent.id, data: { name: null } })
  gone = await createAccount(payload, 'agent', 'gone')
  await payload.delete({ collection: 'users', id: gone.id, overrideAccess: true })
}

beforeAll(seedOnce, 60_000)
afterEach(() => {
  vi.restoreAllMocks()
})

const idOf = (account: Account) => toItemId(account.id)
/** A failed read as the database gives it, whose message repeats what the query asked */
const failedRead = () =>
  new Error('Failed query: select "email" … params: scout@example.com', {
    cause: Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' }),
  })
/** What the log says of it: the account's id and the kind of failure, and nothing else */
const logOf = (account: Account) => [
  [`Could not read account ${account.id} (Error SQLITE_BUSY)`],
]
const seededIds = () => ({
  agent: idOf(agent),
  unnamedAgent: idOf(unnamedAgent),
  editor: idOf(editor),
  admin: idOf(admin),
  gone: idOf(gone),
})

/** A stored account as a read that ignored its `select` would give it. */
const wholeRow = () => ({ ...agent, email: 'scout@example.com', role: 'agent', hash: 'h' })

describeAgentAccountsContract('Payload, for a CMS request with no one signed in', async () => {
  await seedOnce()
  return { accounts: adapter.agentAccountsFor(await requestAs(payload)), ...seededIds() }
})

describeAgentAccountsContract('Payload, as the pages read it', async () => {
  await seedOnce()
  return { accounts: adapter.on(nextWebRequest).agentAccounts, ...seededIds() }
})

describe('the agent accounts read (#1928)', () => {
  it('passes on the id, the name and the agent flag alone, even if the store gave more', async () => {
    const req = await requestAs(payload)
    vi.spyOn(req.payload, 'findByID').mockResolvedValueOnce(wholeRow() as never)

    expect(await adapter.agentAccountsFor(req).find(idOf(agent))).toEqual({
      id: idOf(agent),
      name: 'scout',
      isAgent: true,
    })
  })

  it('selects the name and the role alone, inside the request it is given', async () => {
    const req = await requestAs(payload)
    const findByID = vi.spyOn(req.payload, 'findByID')

    await adapter.agentAccountsFor(req).find(idOf(agent))

    expect(findByID).toHaveBeenCalledOnce()
    const [args] = findByID.mock.calls[0]
    expect(args).toMatchObject({ collection: 'users', depth: 0 })
    expect(args.select).toEqual({ name: true, role: true })
    expect(args.req).toBe(req)
  })

  it('reads nothing for an id that is no stored id', async () => {
    const findByID = vi.spyOn(payload, 'findByID')
    for (const id of idsNamingNothing(idOf(agent))) {
      expect(await adapter.agentAccountsFor(await requestAs(payload)).find(id)).toBeNull()
      expect(await adapter.agentUser(payload, id)).toBeNull()
    }
    expect(findByID).not.toHaveBeenCalled()
  })

  it('answers null when the read fails, so no one is taken for an agent, and logs it', async () => {
    const req = await requestAs(payload)
    vi.spyOn(req.payload, 'findByID').mockRejectedValueOnce(failedRead())
    const logged = vi.spyOn(req.payload.logger, 'error').mockImplementation(() => undefined)

    expect(await adapter.agentAccountsFor(req).find(idOf(agent))).toBeNull()
    expect(logged.mock.calls).toEqual(logOf(agent))
  })
})

describe('the stored agent user, for Payload’s own side (#1928)', () => {
  it('answers the stored account while it is an agent’s', async () => {
    expect(await adapter.agentUser(payload, idOf(agent))).toMatchObject({
      id: agent.id,
      name: 'scout',
      role: 'agent',
    })
  })

  it('answers the user the MCP check reads today, with no password or session secret', async () => {
    const today = await payload.findByID({
      collection: 'users',
      id: agent.id,
      depth: 0,
      overrideAccess: true,
    })
    const user = await adapter.agentUser(payload, idOf(agent))

    expect(user).toEqual(today)
    for (const secret of ['password', 'hash', 'salt', 'resetPasswordToken']) {
      expect(user).not.toHaveProperty(secret)
    }
  })

  it('answers null for a deleted account and for a person’s, staff included', async () => {
    for (const account of [gone, editor, admin]) {
      expect(await adapter.agentUser(payload, idOf(account))).toBeNull()
    }
  })

  it('answers null once the account’s role is no longer agent', async () => {
    const changed = await createAccount(payload, 'agent', 'changed')
    expect(await adapter.agentUser(payload, idOf(changed))).not.toBeNull()

    for (const role of ['editor', 'admin', 'guest']) {
      await payload.db.updateOne({ collection: 'users', id: changed.id, data: { role } })
      expect(await adapter.agentUser(payload, idOf(changed))).toBeNull()
    }
  })

  it('answers null when the read fails, and logs it', async () => {
    vi.spyOn(payload, 'findByID').mockRejectedValueOnce(failedRead())
    const logged = vi.spyOn(payload.logger, 'error').mockImplementation(() => undefined)

    expect(await adapter.agentUser(payload, idOf(agent))).toBeNull()
    expect(logged.mock.calls).toEqual(logOf(agent))
  })
})
