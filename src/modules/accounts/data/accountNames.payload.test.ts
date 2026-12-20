import type { Payload, PayloadRequest } from 'payload'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { toItemId } from '@/platform/payload/storedId'
import {
  type Account,
  bootPayload,
  createAccount,
  requestAs,
} from '@/platform/payload/testing/inMemoryPayload'

import type { AccountsRequestAdapter } from '../domain/ports'
import { idsNamingNothing } from '../testing/ids'

/*
 * The account reference's names read (#1880), on the users collection in in-memory SQLite: what
 * another area gets for an account is its id and name, and nothing else, also for a request with
 * no one signed in, since accounts are private and the read passes access on purpose. Through the
 * adapter, as the composition root binds it (`cms.ts`, `payload.config.ts`).
 */

vi.mock('server-only', () => ({}))

let payload: Payload
let ana: Account
let ben: Account
let unnamed: Account
let adapter: AccountsRequestAdapter<PayloadRequest>

beforeAll(async () => {
  payload = (await bootPayload()).payload
  adapter = (await import('./adapter')).accountsAdapter
  ana = await createAccount(payload, 'admin', 'ana')
  ben = await createAccount(payload, 'editor', 'ben')
  unnamed = await createAccount(payload, 'editor', 'unnamed')
  await payload.update({
    collection: 'users',
    id: unnamed.id,
    data: { name: null },
    overrideAccess: true,
  })
}, 60_000)

afterEach(() => {
  vi.restoreAllMocks()
})

const idOf = (account: Account) => toItemId(account.id)

/** The names, as a visitor's request reads them: no one signed in. */
const namesOf = async (ids: string[]) => adapter.namesFor(await requestAs(payload)).namesOf(ids)

describe('the account names read (#1880)', () => {
  it('gives each account’s id and name, for a request with no one signed in', async () => {
    const names = await namesOf([idOf(ben), idOf(ana)])

    expect(names).toHaveLength(2)
    expect(names).toEqual(
      expect.arrayContaining([
        { id: idOf(ana), name: 'ana' },
        { id: idOf(ben), name: 'ben' },
      ]),
    )
  })

  it('gives the id and name only: no other field of an account can come back', async () => {
    for (const reference of await namesOf([idOf(ana), idOf(ben)])) {
      expect(Object.keys(reference)).toEqual(['id', 'name'])
    }
    const signedIn = await adapter.namesFor(await requestAs(payload, ana)).namesOf([idOf(ana)])
    expect(signedIn).toEqual([{ id: idOf(ana), name: 'ana' }])
  })

  it('passes on the id and name alone even if the store gave more', async () => {
    const req = await requestAs(payload)
    const row = { id: ana.id, name: 'ana', email: 'ana@example.com', role: 'admin' }
    vi.spyOn(req.payload, 'findByID').mockResolvedValueOnce(row as never)

    expect(await adapter.namesFor(req).namesOf([idOf(ana)])).toEqual([
      { id: idOf(ana), name: 'ana' },
    ])
  })

  it('selects the name alone, once per account, inside the request it is given', async () => {
    const req = await requestAs(payload)
    const findByID = vi.spyOn(req.payload, 'findByID')

    await adapter.namesFor(req).namesOf([idOf(ana), idOf(ben), idOf(ana)])

    expect(findByID).toHaveBeenCalledTimes(2)
    for (const [args] of findByID.mock.calls) {
      expect(args).toMatchObject({ collection: 'users', select: { name: true }, depth: 0 })
      expect(args.req).toBe(req)
    }
  })

  it('leaves out only an account whose read fails, and logs it', async () => {
    const req = await requestAs(payload)
    const findByID = req.payload.findByID.bind(req.payload)
    vi.spyOn(req.payload, 'findByID').mockImplementation(((
      args: Parameters<typeof findByID>[0],
    ) =>
      String(args.id) === String(ben.id)
        ? Promise.reject(new Error('the read failed'))
        : findByID(args)) as typeof req.payload.findByID)
    const logged = vi.spyOn(req.payload.logger, 'error').mockImplementation(() => undefined)

    expect(await adapter.namesFor(req).namesOf([idOf(ben), idOf(ana)])).toEqual([
      { id: idOf(ana), name: 'ana' },
    ])
    expect(logged).toHaveBeenCalledOnce()
  })

  it('gives an account with no name as one with an empty name', async () => {
    expect(await namesOf([idOf(unnamed)])).toEqual([{ id: idOf(unnamed), name: null }])
  })

  it('leaves out a deleted account, and an id that is no stored id without a read', async () => {
    const gone = await createAccount(payload, 'editor', 'gone')
    await payload.delete({ collection: 'users', id: gone.id, overrideAccess: true })

    expect(await namesOf([idOf(gone), idOf(ana)])).toEqual([{ id: idOf(ana), name: 'ana' }])

    const findByID = vi.spyOn(payload, 'findByID')
    expect(await namesOf(idsNamingNothing(idOf(ana)))).toEqual([])
    expect(await namesOf([])).toEqual([])
    expect(findByID).not.toHaveBeenCalled()
  })
})
