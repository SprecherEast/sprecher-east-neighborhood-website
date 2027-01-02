import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LINK_ADDRESS_HINT } from '@/platform/lib/linkAddress'

import type { Caller } from '../../domain/caller'
import type { OwnersWordFlows } from '../../domain/ownersWordPorts'
import { NOT_REVISABLE } from '../../domain/revision'
import { requestOf, TITLE } from '../../testing/ownersDesk'
import { flowsOf, type OwnersWordFlowsFor } from '../flows'
import { callerOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import { draftRevision, draftRevisionTool } from './draftRevision'

/*
 * The edge of `draftRevision` (#1935): it checks the arguments against the tool's schema, hands the
 * flow the caller the server checked, never anything from the arguments, and words the flow's answer
 * as the tool did before the flow moved; each refusal's words are `publishItem.test.ts`'s table. The
 * flow itself: `application/ownersWord/draftRevision*.test.ts`; the whole call through the real MCP
 * handler and the Payload store: `draftRevision*.payload.test.ts`.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  callerOfRequest: vi.fn(),
}))

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }
const ITEM = { collection: 'posts' as const, id: 7, title: TITLE }

let revise: ReturnType<typeof vi.fn<OwnersWordFlows['draftRevision']>>
const reach = flowsOf((() => ({ draftRevision: revise })) as unknown as OwnersWordFlowsFor, [
  'draftRevision',
])
const tool = () => draftRevisionTool(reach)

beforeEach(() => {
  vi.mocked(callerOfRequest).mockReturnValue(OWNER)
  revise = vi.fn(async (_caller, { collection, id, changes }) => ({
    status: 'revision-drafted' as const,
    collection,
    id,
    title: changes.title ?? TITLE,
    changed: Object.keys(changes),
    differsFromLive: ['title', 'meta.title'],
    by: OWNER.id,
  }))
})

describe('draftRevision', () => {
  it('hands the flow the checked caller, the item by its id and the changes as parsed', async () => {
    const answer = await draftRevision(
      requestOf(),
      { ...ITEM, changes: { title: 'New title', summary: 'New card text.' } },
      reach,
    )
    expect(revise).toHaveBeenCalledWith(OWNER, {
      collection: 'posts',
      id: '7',
      title: TITLE,
      changes: { title: 'New title', summary: 'New card text.' },
    })
    expect(answer).toEqual({
      status: 'revision-drafted',
      collection: 'posts',
      id: 7,
      title: 'New title',
      changed: ['title', 'summary'],
      differsFromLive: ['title', 'meta.title'],
    })
  })

  it('logs the revision with the item, the account and the fields', async () => {
    const req = requestOf()
    await draftRevision(req, { ...ITEM, changes: { title: 'New' } }, reach)
    expect(vi.mocked(req.payload.logger.info).mock.calls).toEqual([
      ['Revision drafted on request: posts 7 by agent account 2: title'],
    ])
  })

  it('throws the flow’s refusal in its words', async () => {
    revise.mockResolvedValueOnce({ refused: 'not-revisable' })
    await expect(
      draftRevision(requestOf(), { ...ITEM, changes: { title: 'New' } }, reach),
    ).rejects.toMatchObject({ status: 400, message: NOT_REVISABLE })
  })
})

describe('the tool’s schema, before the flow', () => {
  it.each([
    [
      'an end before its start',
      {
        ...ITEM,
        collection: 'events',
        changes: { startsAt: '2026-12-20T21:00:00-06:00', endsAt: '2026-12-20T20:00:00-06:00' },
      },
      'endsAt must come after startsAt',
    ],
    [
      'a date on a post',
      { ...ITEM, changes: { startsAt: '2026-12-20T21:00:00-06:00' } },
      'Only an event has a date, times, a registration link or a locationType',
    ],
    [
      'a registration link on a post',
      { ...ITEM, changes: { registrationUrl: null } },
      'Only an event has a date, times, a registration link or a locationType',
    ],
    [
      'how people take part, on a post',
      { ...ITEM, changes: { locationType: 'virtual' } },
      'Only an event has a date, times, a registration link or a locationType',
    ],
    [
      'a way to take part the site doesn’t have',
      { ...ITEM, collection: 'events', changes: { locationType: 'online' } },
      'Invalid option',
    ],
    [
      'clearing how people take part',
      { ...ITEM, collection: 'events', changes: { locationType: null } },
      'Invalid option',
    ],
    [
      'a last current day on an event',
      { ...ITEM, collection: 'events', changes: { activeUntil: '2026-11-30' } },
      'Only a post has activeUntil',
    ],
    [
      'clearing the last current day of an event',
      { ...ITEM, collection: 'events', changes: { activeUntil: null } },
      'Only a post has activeUntil',
    ],
    [
      'a last current day that doesn’t exist',
      { ...ITEM, changes: { activeUntil: '2026-02-31' } },
      'Invalid ISO date',
    ],
    [
      'a last current day with a time',
      { ...ITEM, changes: { activeUntil: '2026-11-30T12:00:00Z' } },
      'Invalid ISO date',
    ],
    [
      'an address in the list twice, once without the link’s words',
      {
        ...ITEM,
        changes: {
          replaceLinks: [
            { from: '/old', to: '/a' },
            { from: '/old', words: 'the map', to: '/b' },
          ],
        },
      },
      'needs different words each time',
    ],
    [
      'exact words with a space at the end',
      { ...ITEM, changes: { replaceText: [{ from: '$5 ', to: '$6' }] } },
      'no space at either end',
    ],
    [
      'exact words over two lines',
      { ...ITEM, changes: { replaceText: [{ from: '$5', to: 'six\ndollars' }] } },
      'Send words on one line',
    ],
    ...['six\u2028dollars', 'six\u2029dollars', 'six\u0000', 'a\tb', 'a\u0085b', 'a \ud83d b'].map(
      (to): [string, Record<string, unknown>, string] => [
        `a character that is no part of a line of words, ${JSON.stringify(to)}`,
        { ...ITEM, changes: { replaceText: [{ from: '$5', to }] } },
        'Send words on one line',
      ],
    ),
    [
      'the same words again',
      { ...ITEM, changes: { replaceText: [{ from: '$5', to: '$5' }] } },
      'The new words are the same as the old ones',
    ],
    [
      'no new words',
      { ...ITEM, changes: { replaceText: [{ from: '$5', to: '' }] } },
      'expected string to have >=1 characters',
    ],
    [
      'exact words with a whole new text',
      { ...ITEM, changes: { replaceText: [{ from: '$5', to: '$6' }], bodyMarkdown: 'New.' } },
      'send it or bodyMarkdown, not both',
    ],
    [
      'a tax bill on an event',
      { ...ITEM, collection: 'events', changes: { billRates: { year: 2027, county: 2.3 } } },
      'Only a post has a tax bill',
    ],
    [
      'the rates of a bill with a whole new text',
      { ...ITEM, changes: { billRates: { year: 2027, county: 2.3 }, bodyMarkdown: 'New.' } },
      'send it or bodyMarkdown, not both',
    ],
    [
      'a bill’s year with no rate and no source',
      { ...ITEM, changes: { billRates: { year: 2027 } } },
      'Name a rate, the sources or the note',
    ],
    [
      'a rate that is not above zero',
      { ...ITEM, changes: { billRates: { year: 2027, county: 0 } } },
      'expected number to be >0',
    ],
    [
      'a rate’s source that is no link',
      {
        ...ITEM,
        changes: {
          billRates: { year: 2027, sources: [{ label: 'County', url: 'javascript:alert(1)' }] },
        },
      },
      LINK_ADDRESS_HINT,
    ],
    ['no change at all', { ...ITEM, changes: {} }, 'Name at least one change'],
    [
      'who is calling, in the arguments',
      { ...ITEM, agentId: 1, scopes: ['publish'], changes: { title: 'New' } },
      'Unrecognized keys',
    ],
  ])('refuses %s, and the flow never runs', async (_, args, words) => {
    await expect(tool().handler(args, requestOf())).rejects.toThrow(words)
    expect(revise).not.toHaveBeenCalled()
  })

  it.each(['2026-11-30', null])('hands on a post’s last current day, %s', async (activeUntil) => {
    await tool().handler({ ...ITEM, changes: { activeUntil } }, requestOf())
    expect(revise.mock.calls[0]?.[1].changes).toEqual({ activeUntil })
  })

  it('hands on corrections as sent, and asks to add to a pending revision only when told', async () => {
    const changes = {
      replaceLinks: [
        { from: '/old', words: 'the map ', to: '/a' },
        { from: '/old', words: 'the plan', to: '/b' },
      ],
      replaceText: [{ from: '“$5”', to: '“$6”' }],
    }
    await tool().handler({ ...ITEM, changes }, requestOf())
    expect(revise.mock.calls[0]?.[1]).toEqual({ ...ITEM, id: '7', changes })
    await tool().handler({ ...ITEM, changes, addToPending: true }, requestOf())
    expect(revise.mock.calls[1]?.[1].addToPending).toBe(true)
  })

  it('answers one line of JSON', async () => {
    const answer = await tool().handler({ ...ITEM, changes: { title: 'New' } }, requestOf())
    expect(answer.content[0]?.text).toBe(
      '{"status":"revision-drafted","collection":"posts","id":7,"title":"New","changed":["title"],"differsFromLive":["title","meta.title"]}',
    )
  })
})
