import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { NOT_REVISABLE, REVISION_PREFIX } from '../../domain/revision'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { PUBLISHER } from '../../testing/publishRuleHarness'
import { revisionFixtures } from '../../testing/revisionFixtures'

// A save refreshes the pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * Fixing a link in a live post without sending its text again (#1943), over real MCP requests to
 * Payload on in-memory SQLite: only the named links change, in the text and inside blocks, every
 * other node is saved as it was, and the rules of `draftRevision` (owner's OAuth connection,
 * exact title, a draft only) hold. Wrong links are refused, the item untouched.
 */

let h: PublishOnRequestHarness

beforeAll(async () => {
  h = await bootPublishOnRequest()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const { liveItem, live, latest, revise } = revisionFixtures(() => h)

const OLD = 'https://example.com/old'
const KEEP = 'https://example.com/keep'
const NEW = 'https://example.com/new'

const link = (url: string, label: string) => ({
  type: 'link',
  version: 3,
  format: '',
  indent: 0,
  direction: 'ltr',
  fields: { linkType: 'custom', url, newTab: true },
  children: [
    { type: 'text', version: 1, text: label, format: 1, mode: 'normal', style: '', detail: 0 },
  ],
})
const block = (blockType: string, fields: Record<string, unknown>) => ({
  type: 'block',
  version: 2,
  format: '',
  fields: { id: `${blockType}-1`, blockName: '', blockType, ...fields },
})

/** A text with a link in a paragraph and in each kind of block that holds one, and blocks that hold none. */
function richText() {
  const content = paragraph('Intro.')
  content.root.children.push(
    { type: 'paragraph', version: 1, children: [link(OLD, 'the old page')] } as never,
    { type: 'paragraph', version: 1, children: [link(KEEP, 'a good link')] } as never,
    block('steps', {
      steps: [
        { id: 's1', heading: 'Join', body: 'Do it.', linkLabel: 'Sign up', linkUrl: OLD },
        { id: 's2', heading: 'Come', body: 'Be there.' },
      ],
    }) as never,
    block('timeline', {
      entries: [
        { id: 't1', date: 'Dec 5', status: 'done', title: 'Vote', linkLabel: 'Read', linkUrl: OLD },
        {
          id: 't2',
          date: 'Jan 9',
          status: 'next',
          title: 'Hearing',
          linkLabel: 'Notice',
          linkUrl: KEEP,
        },
      ],
    }) as never,
    block('keyFacts', {
      facts: [
        { id: 'k1', label: 'Where', value: 'Hall', icon: 'place', certainty: 'confirmed' },
        {
          id: 'k2',
          label: 'Form',
          value: 'Online',
          icon: 'info',
          certainty: 'confirmed',
          linkLabel: 'Open it',
          linkUrl: OLD,
        },
      ],
    }) as never,
    block('outcomeFork', {
      question: 'What next?',
      outcomes: [
        { id: 'o1', title: 'Yes', tone: 'go', description: 'Go.' },
        { id: 'o2', title: 'No', tone: 'stop', description: 'Stop.' },
      ],
    }) as never,
    block('code', { language: 'css', code: OLD }) as never,
  )
  return content
}

describe('draftRevision: replaceLinks', () => {
  it('changes only the named links, in the text and in blocks, and keeps every other node as it was', async () => {
    const item = await liveItem('posts', { content: richText() })
    const before = JSON.stringify((await live('posts', item.id)).content)
    const answer = await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: OLD, to: NEW, text: 'Pick your meeting' }] },
    })
    expect(answer).toMatchObject({ status: 'revision-drafted', changed: ['replaceLinks'] })

    const draft = await latest('posts', item.id)
    const after = JSON.stringify(draft.content)
    // The blocks' text fields take the words in `linkLabel`, a paragraph link in its own text
    const expected = before
      .replaceAll(`"linkUrl":"${OLD}"`, `"linkUrl":"${NEW}"`)
      .replaceAll(`"url":"${OLD}"`, `"url":"${NEW}"`)
      .replace('"linkLabel":"Sign up"', '"linkLabel":"Pick your meeting"')
      .replace('"linkLabel":"Read"', '"linkLabel":"Pick your meeting"')
      .replace('"linkLabel":"Open it"', '"linkLabel":"Pick your meeting"')
      .replace('"text":"the old page"', '"text":"Pick your meeting"')
    expect(after).toBe(expected)
    expect(after).toContain(KEEP)
    expect(after).toContain(`"code":"${OLD}"`)
    expect(after.split(NEW)).toHaveLength(5)
  })

  it('keeps the live version as it was, saves a draft and records the revision', async () => {
    const item = await liveItem('posts', { content: richText() })
    const before = await live('posts', item.id)
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: OLD, to: NEW }] },
    })
    expect(await live('posts', item.id)).toEqual(before)
    const draft = await latest('posts', item.id)
    expect(draft).toMatchObject({ _status: 'draft', title: item.title })
    expect(String(draft.publishDecision)).toContain(`${REVISION_PREFIX} (agent account`)
    expect(String(draft.publishDecision)).toContain('replaceLinks')
    expect(await h.isPublished('posts', item.id)).toBe(true)
  })

  it('changes the other fields of the same call and adds to a pending revision', async () => {
    const item = await liveItem('posts', { content: richText() })
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: OLD, to: NEW }], summary: 'New card text.' },
    })
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: KEEP, to: '/events' }] },
    })
    const draft = await latest('posts', item.id)
    expect(JSON.stringify(draft.content)).not.toContain(`"url":"${KEEP}"`)
    expect(JSON.stringify(draft.content)).toContain('"url":"/events"')
    expect(JSON.stringify(draft.content)).toContain(NEW)
    expect((draft.meta as Record<string, unknown>).description).toBe('New card text.')
  })

  it('refuses a link the text does not have, changing nothing, even when another one matches', async () => {
    const item = await liveItem('posts', { content: richText() })
    const result = await revise(item, {
      replaceLinks: [
        { from: OLD, to: NEW },
        { from: 'https://example.com/missing', to: NEW },
      ],
    })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('#2')
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })

  it('refuses an address that is only part of a link, plain text or a block’s other field', async () => {
    const item = await liveItem('posts', { content: richText() })
    for (const from of ['https://example.com/ol', 'Intro.', 'css']) {
      const result = await revise(item, { replaceLinks: [{ from, to: NEW }] })
      expect(result.isError).toBe(true)
    }
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })

  it.each([
    ['a script address', 'javascript:alert(1)'],
    ['a data address', 'data:text/html,x'],
    ['an address with no scheme', 'example.com/new'],
    ['a protocol-relative address', '//evil.example/new'],
    ['a backslash path', '/\\evil.example'],
    ['an address with a space', 'https://example.com/a b'],
    ['an address with a leading space', ' https://example.com/new'],
    ['an empty address', ''],
  ])('refuses %s as the new address', async (_, to) => {
    const item = await liveItem('posts', { content: richText() })
    const result = await revise(item, { replaceLinks: [{ from: OLD, to }] })
    expect(result.isError).toBe(true)
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })

  it.each([
    ['an empty list', { replaceLinks: [] }],
    [
      'too many links',
      { replaceLinks: Array.from({ length: 21 }, (_, i) => ({ from: `${OLD}${i}`, to: NEW })) },
    ],
    ['a field it does not define', { replaceLinks: [{ from: OLD, to: NEW, newTab: false }] }],
    ['a new body with it', { replaceLinks: [{ from: OLD, to: NEW }], bodyMarkdown: 'Other.' }],
    [
      'the same address twice',
      {
        replaceLinks: [
          { from: OLD, to: NEW },
          { from: OLD, to: KEEP },
        ],
      },
    ],
    [
      'a new address over the tightest stored limit',
      { replaceLinks: [{ from: OLD, to: `${NEW}/${'a'.repeat(500)}` }] },
    ],
    ['empty words', { replaceLinks: [{ from: OLD, to: NEW, text: ' ' }] }],
  ])('refuses %s', async (_, changes) => {
    const item = await liveItem('posts', { content: richText() })
    expect((await revise(item, changes)).isError).toBe(true)
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })

  it('works on an event’s text too, and refuses a wrong title with the one answer', async () => {
    const linked = paragraph('Intro.')
    linked.root.children.push({
      type: 'paragraph',
      version: 1,
      children: [link(OLD, 'x')],
    } as never)
    const item = await liveItem('events', { content: linked })
    const wrong = await revise(
      { ...item, title: `${item.title}!` },
      { replaceLinks: [{ from: OLD, to: NEW }] },
    )
    expect(wrong.text).toContain(NOT_REVISABLE)
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: OLD, to: NEW }] },
    })
    expect(JSON.stringify((await latest('events', item.id)).content)).toContain(NEW)
    expect(JSON.stringify((await live('events', item.id)).content)).not.toContain(NEW)
  })

  it('is refused for an API key and a connection without publish, like the rest of the tool', async () => {
    const item = await liveItem('posts', { content: richText() })
    const args = { ...item, changes: { replaceLinks: [{ from: OLD, to: NEW }] } }
    const byKey = await h.mcp.call(
      'tools/call',
      { name: 'draftRevision', arguments: args },
      PUBLISHER,
    )
    expect(byKey.status).toBe(403)
    await h.setClientScopes(['read', 'suggest'])
    const noScope = await h.mcp.call(
      'tools/call',
      { name: 'draftRevision', arguments: args },
      h.owner,
    )
    expect(noScope.status).toBe(403)
    expect(await latest('posts', item.id)).toMatchObject({ _status: 'published' })
  })

  it('a pending revision made by a link fix is published by the owner naming its title, like any other', async () => {
    const item = await liveItem('posts', { content: richText() })
    await h.answerOf('draftRevision', {
      ...item,
      changes: { replaceLinks: [{ from: OLD, to: NEW }] },
    })
    await h.answerOf('publishItem', item)
    expect(JSON.stringify((await live('posts', item.id)).content)).toContain(NEW)
  })
})
