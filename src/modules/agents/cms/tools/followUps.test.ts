import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { FollowUpFlows } from '../../domain/followUpPorts'
import { type ListedFollowUp, MAX_SAVED_AT_ONCE } from '../../domain/followUps'
import type { Scope } from '../../domain/scopes'
import { requestOf } from '../../testing/ownersDesk'
import type * as scopes from '../scopes'
import { scopesOfRequest } from '../scopes'
import { findFollowUpsTool, saveFollowUpsTool } from './followUps'

/*
 * The follow-ups list's two tools at the edge (#2284): they run only with `suggest`, take an entry
 * only when it says enough, hand the use cases the caller the server checked, and word each
 * refusal. The rules are the use cases' (`application/followUps/followUpFlows.test.ts`).
 */

// `requireScope` and `callerOfRequest` read the request inside their own module, so they follow the mock here.
vi.mock('../scopes', async (importOriginal) => {
  const real = await importOriginal<typeof scopes>()
  const scopesOfRequest = vi.fn((_req: PayloadRequest): Scope[] => ['read', 'suggest'])
  return {
    ...real,
    scopesOfRequest,
    requireScope: (req: PayloadRequest, scope: Scope) => {
      if (!scopesOfRequest(req).includes(scope)) throw real.notAllowed()
    },
    callerOfRequest: (req: PayloadRequest) => ({
      id: String(req.user?.id),
      scopes: scopesOfRequest(req),
      credential: 'key' as const,
    }),
  }
})

const CALLER = { id: '2', scopes: ['read', 'suggest'], credential: 'key' }
const NEW = {
  check: 'Are the 2028 rates out?',
  lookAt: 'https://city.example/rates',
  nextLook: '2027-12-01',
}

const listed = (extra: Partial<ListedFollowUp> = {}): ListedFollowUp => ({
  ...NEW,
  id: '4',
  expected: null,
  item: { collection: 'posts', id: '7', title: 'Road work', path: '/posts/road-work' },
  note: null,
  lastLookedAt: null,
  due: false,
  fromTimeline: false,
  passed: false,
  ...extra,
})

const flows = { findFollowUps: vi.fn(), saveFollowUps: vi.fn() }
const reach = () => flows as unknown as FollowUpFlows
const textOf = (answer: { content: { text?: string }[] }) =>
  JSON.parse(answer.content[0]?.text ?? '')

const find = (args: Record<string, unknown> = {}) =>
  findFollowUpsTool(reach).handler(args, requestOf())
const save = (...followUps: unknown[]) =>
  saveFollowUpsTool(reach).handler({ followUps }, requestOf())

beforeEach(() => {
  vi.mocked(scopesOfRequest).mockReturnValue(['read', 'suggest'])
  flows.findFollowUps.mockReset().mockResolvedValue({
    today: '2027-01-12',
    items: [listed({ due: true }), listed({ id: '5', item: null })],
  })
  flows.saveFollowUps.mockReset().mockResolvedValue({ saved: [{ status: 'added', id: '4' }] })
})

describe('findFollowUps', () => {
  it('answers every open one, with ids as numbers and how many are due', async () => {
    const answer = textOf(await find())
    expect(answer).toMatchObject({ status: 'follow-ups', today: '2027-01-12', open: 2, due: 1 })
    expect(answer.followUps).toMatchObject([
      { id: 4, due: true, item: { collection: 'posts', id: 7, path: '/posts/road-work' } },
      { id: 5, due: false, item: null },
    ])
    expect(flows.findFollowUps).toHaveBeenCalledWith(CALLER)
  })

  it('gives only what is due when asked, still counting all', async () => {
    const answer = textOf(await find({ due: true }))
    expect(answer).toMatchObject({ open: 2, due: 1 })
    expect(answer.followUps).toHaveLength(1)
  })
})

describe('saveFollowUps', () => {
  it('hands on a new one with every field, and answers its id as a number', async () => {
    const answer = await save({ ...NEW, item: { collection: 'posts', id: 7 } })
    expect(textOf(answer)).toEqual({ status: 'saved', followUps: [{ status: 'added', id: 4 }] })
    expect(flows.saveFollowUps).toHaveBeenCalledWith(CALLER, [
      { ...NEW, id: null, expected: null, item: { collection: 'posts', id: '7' }, note: null },
    ])
  })

  it('hands on only what a look changes', async () => {
    await save({ id: 4, nextLook: '2027-12-08' }, { id: 5, status: 'handled', note: 'Updated.' })
    expect(flows.saveFollowUps).toHaveBeenCalledWith(CALLER, [
      { id: '4', nextLook: '2027-12-08' },
      { id: '5', status: 'handled', note: 'Updated.' },
    ])
  })

  it.each([
    ['a new one with no day to look', { ...NEW, nextLook: undefined }],
    ['a new one with no place to look', { ...NEW, lookAt: undefined }],
    ['a new one already handled', { ...NEW, status: 'handled' }],
    ['an address that isn’t https', { ...NEW, lookAt: 'http://city.example' }],
    ['a day that doesn’t exist', { ...NEW, nextLook: '2027-02-30' }],
    ['an item of a type it can’t follow', { ...NEW, item: { collection: 'users', id: 1 } }],
    ['a field it doesn’t have', { ...NEW, milestone: 'posts|7' }],
    ['a look that settles nothing', { id: 4, note: 'Looked.' }],
    ['a look that changes what is asked', { id: 4, check: 'Else?', nextLook: '2027-12-08' }],
  ])('refuses %s, and keeps nothing', async (_what, entry) => {
    await expect(save(entry)).rejects.toThrow()
    expect(flows.saveFollowUps).not.toHaveBeenCalled()
  })

  it('takes as many in one call as the scan of the site sends, and no more', async () => {
    const entries = (count: number) => Array.from({ length: count }, () => NEW)
    await save(...entries(MAX_SAVED_AT_ONCE))
    expect(flows.saveFollowUps).toHaveBeenCalledOnce()
    await expect(save(...entries(MAX_SAVED_AT_ONCE + 1))).rejects.toThrow()
    await expect(save()).rejects.toThrow()
  })

  it.each([
    [{ refused: 'no-item', entry: 1 }, 'followUps[1] names a post, event or page that is not'],
    [{ refused: 'no-follow-up', entry: 0 }, 'followUps[0] names a follow-up that is not on'],
    [{ refused: 'not-allowed', entry: 0 }, 'this connection may not change the follow-ups list'],
  ])('says which entry stopped it: %o', async (refusal, words) => {
    flows.saveFollowUps.mockResolvedValue(refusal)
    await expect(save(NEW)).rejects.toThrow(`Nothing was saved: ${words}`)
  })
})

describe('a credential without suggest', () => {
  it('reads and saves nothing', async () => {
    vi.mocked(scopesOfRequest).mockReturnValue(['read', 'publish', 'runs', 'review'])
    await expect(find()).rejects.toThrow()
    await expect(save(NEW)).rejects.toThrow()
    expect(flows.findFollowUps).not.toHaveBeenCalled()
    expect(flows.saveFollowUps).not.toHaveBeenCalled()
  })
})
