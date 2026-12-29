import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  block,
  boldText,
  type LexicalNode,
  linkNode,
  paragraph,
  root,
  text,
} from '@/platform/lib/lexicalNodes'

import { NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'

import { NOT_SAVED } from '../../domain/publishOnRequest'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * One link of several, a few exact words, and a revision already pending (#2208), over real MCP
 * requests to Payload on in-memory SQLite. What cannot be told apart is refused, the item
 * untouched; a pending revision is never added to unless the call asks for it.
 */

let h: PublishOnRequestHarness
beforeAll(async () => {
  h = await bootPublishOnRequest()
})
beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})
const { liveItem, live, latest, revise } = revisionFixtures(() => h)

const RENT = 'https://example.com/rent'
const MAP = 'https://example.com/map'

const steps = (...rows: Record<string, unknown>[]) =>
  block('steps-1', {
    blockName: '',
    blockType: 'steps',
    steps: rows.map((row, i) => ({ id: `s${i}`, heading: 'Go', body: 'Do it.', ...row })),
  })

/** Two links to one address, a price split by formatting, curly quotes and a block with a price. */
const content = (...more: LexicalNode[]) =>
  root([
    paragraph(linkNode('Skate rentals', RENT), text(' and '), linkNode('the park map', RENT)),
    paragraph(text('Skates are '), boldText('$5'), text(' a day at the “Old Hut”.')),
    steps(
      {
        heading: 'Rent skates',
        body: 'Pay $12 for the season.',
        linkLabel: 'Rent now',
        linkUrl: RENT,
      },
      { heading: 'Skate', body: 'It’s open until dusk.', linkLabel: 'Rent now', linkUrl: RENT },
    ),
    ...more,
  ])
const contentOf = (doc: Record<string, unknown>) => JSON.stringify(doc.content)

/** The call is refused with these words, and nothing waits on the live item. */
async function refuses(changes: object, words: string) {
  const item = await liveItem('posts', { content: content() })
  const result = await revise(item, changes)
  expect(result.isError).toBe(true)
  expect(result.text).toContain(words)
  expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
}

describe.each(['posts', 'events'] as const)('corrections to the text of live %s', (collection) => {
  it('changes one of two links with the same address, named by its words', async () => {
    const item = await liveItem(collection, { content: content() })
    const before = contentOf(await live(collection, item.id))
    const answer = await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: RENT, words: 'the park map', to: MAP }] },
    })
    expect(answer).toMatchObject({ changed: ['replaceLinks'], differsFromLive: ['content'] })
    const after = contentOf(await latest(collection, item.id))
    expect(after.split(MAP)).toHaveLength(2)
    // Only that one address changed: put back, the text is the one that is live
    expect(after.replace(MAP, RENT)).toBe(before)
    expect(contentOf(await live(collection, item.id))).toBe(before)
  })

  it('changes exact words in the text and in a block, and nothing else', async () => {
    const item = await liveItem(collection, { content: content() })
    const before = contentOf(await live(collection, item.id))
    await h.answerOf('draftRevision', {
      ...item,
      changes: {
        replaceText: [
          { from: '$5', to: '$6' },
          { from: '$12', to: '$15' },
          { from: '“Old Hut”', to: '“New Hut”' },
        ],
      },
    })
    const after = contentOf(await latest(collection, item.id))
    expect(after).toBe(
      before.replace('"$5"', '"$6"').replace('$12', '$15').replace('“Old Hut”', '“New Hut”'),
    )
    await h.answerOf('publishItem', item)
    expect(contentOf(await live(collection, item.id))).toBe(after)
  })
})

describe('a correction that can’t be told apart changes nothing', () => {
  it.each([
    [
      'a link repeated in a block',
      { from: RENT, words: 'Rent now', to: MAP },
      'more than one link',
    ],
    ['a link by words it doesn’t have', { from: RENT, words: 'The park map', to: MAP }, '#1'],
  ])('%s', async (_, link, words) => refuses({ replaceLinks: [link] }, words))

  it.each([
    ['words that are not there', { from: '$7', to: '$8' }, 'not in the current text'],
    ['words there several times', { from: 'Rent', to: 'Hire' }, '3 times'],
    ['words split across formatting', { from: 'are $5 a day', to: 'are $6 a day' }, 'formatting'],
    ['straight quotes for curly ones', { from: '"Old Hut"', to: 'hut' }, 'quotes and spaces'],
    ['a straight apostrophe', { from: "It's open", to: 'Open' }, 'quotes and spaces'],
    ['a link’s words', { from: 'the park map', to: 'the map' }, 'replaceLinks'],
  ])('%s', async (_, words, reason) => refuses({ replaceText: [words] }, reason))

  it('one good replacement beside a bad one', async () => {
    await refuses(
      { replaceText: [{ from: '$12', to: '$15' }], replaceLinks: [{ from: MAP, to: RENT }] },
      'replaceLinks #1',
    )
  })
})

describe('a correction too long for its block’s field', () => {
  it('waits as a draft and is refused by publishItem, the live version kept', async () => {
    const item = await liveItem('posts', { content: content() })
    const long = `Skate ${'and skate '.repeat(12)}again`
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceText: [{ from: 'It’s open until dusk.', to: long }] },
    })
    // A step's words have room for it, a step's heading (80 characters) doesn't
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceText: [{ from: 'Rent skates', to: long }] },
      addToPending: true,
    })
    expect((await h.call('publishItem', item)).text).toContain(NOT_SAVED)
    expect(contentOf(await live('posts', item.id))).not.toContain(long)
  })
})

describe('an earlier revision still pending', () => {
  it('refuses a small fix, naming what is pending, so it never goes live with it', async () => {
    const item = await liveItem('posts', { content: content() })
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceText: [{ from: '$12', to: '$99' }], summary: 'Not approved yet.' },
    })
    const waiting = await latest('posts', item.id)
    const fix = { ...item, changes: { activeUntil: '2026-11-30' } }

    const refused = await h.call('draftRevision', fix)
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('still pending')
    expect(refused.text).toContain('content, meta.description')
    expect(await latest('posts', item.id)).toEqual(waiting)

    const added = await h.answerOf('draftRevision', { ...fix, addToPending: true })
    expect(added.changed).toEqual(['activeUntil'])
    expect([...(added.differsFromLive as string[])].sort()).toEqual([
      'activeUntil',
      'content',
      'meta.description',
    ])
  })

  it('no longer counts once it is live', async () => {
    const item = await liveItem('posts', { content: content() })
    await h.answerOf('draftRevision', { ...item, changes: { summary: 'New card text.' } })
    await h.answerOf('publishItem', item)
    const next = await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceText: [{ from: '$12', to: '$15' }] },
    })
    expect(next.differsFromLive).toEqual(['content'])
  })
})

describe('a save by staff landing between the read and ours', () => {
  it('is kept, and the call refused, so it never goes live with a small fix', async () => {
    const item = await liveItem('posts', { content: content() })
    const update = h.payload.update.bind(h.payload)
    const find = h.payload.findByID.bind(h.payload)
    let drafts = 0
    // The desk reads the draft once for the rules and once more to save: staff save in between
    const spy = vi.spyOn(h.payload, 'findByID').mockImplementation((async (args: never) => {
      const { draft } = args as { draft?: boolean }
      if (draft && ++drafts === 2) {
        const data = { meta: { description: 'Half typed' } }
        const staff = { user: h.admin, context: NO_REVALIDATE }
        await update({ collection: 'posts', id: item.id, data, draft: true, ...staff })
      }
      return find(args)
    }) as never)
    try {
      const result = await revise(item, { activeUntil: '2026-11-30' })
      expect(result.isError).toBe(true)
      expect(result.text).toContain('saved while this call was running')
    } finally {
      spy.mockRestore()
    }
    const waiting = await latest('posts', item.id)
    expect(waiting).toMatchObject({ _status: 'draft', meta: { description: 'Half typed' } })
    expect(waiting.activeUntil ?? null).toBeNull()
    // Staff's draft is theirs: the tool can't put it live
    expect((await h.call('publishItem', item)).isError).toBe(true)
  })
})
