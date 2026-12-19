import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createAccount } from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey } from '@/platform/payload/testing/mcpRequest'

import { NOT_OWN_DRAFT } from '../../domain/draftPictures'
import { markerText, placedOf } from '../../domain/pictures'
import { REVIEWED } from '../../domain/review.fixtures'
import { registerClient, signIn } from '../../testing/oauthFlow'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../../testing/publishOnRequestHarness'
import { PUBLISHER } from '../../testing/publishRuleHarness'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
// A small library of two pictures, in place of the real one
vi.mock('../../data/pictures/libraryDir', async () => {
  const path = await import('node:path')
  const dir = path.join(process.cwd(), 'src', 'modules', 'agents', 'testing', 'pictures')
  return { libraryDir: () => dir }
})

/**
 * Pictures on a draft the caller's own run filed (#2044), over real MCP requests to Payload on
 * in-memory SQLite: an agent with `suggest` (here an API key) puts library pictures on its own
 * waiting suggestion, and is refused, with nothing changed, on another agent's draft, a live item, a
 * draft taken back to the queue, and a name the library doesn't have. Placing pictures makes a
 * review recorded before it stale.
 */

let h: PublishOnRequestHarness
const OTHER = 'other-scout-key-for-tests-0123456789'
const OTHER_RUN = 'other-scout-2026-12-14'
/** The reviewer's OAuth token: only an OAuth connection is offered the review tools (#1976). */
let reviewerToken: string

beforeAll(async () => {
  h = await bootPublishOnRequest()
  const other = await createAccount(h.payload, 'agent', 'other-scout')
  await createMcpKey(h.payload, h.admin, other.id, OTHER)
  const reviewer = await createAccount(h.payload, 'agent', 'reviewer')
  const reviewerClient = await registerClient(h.payload, h.admin, reviewer, {
    name: 'Reviewer',
    scopes: ['read', 'review'],
  })
  reviewerToken = (await signIn(h.payload, h.admin, reviewerClient, 'read review')).body
    .access_token
  await h.payload.create({
    collection: 'agent-runs',
    data: {
      runId: OTHER_RUN,
      agentName: 'Other scout',
      pipelineVersion: 1,
      repoCommit: 'b'.repeat(40),
      status: 'running',
      startedAt: '2026-12-14T08:00:00.000Z',
    },
    user: other,
    overrideAccess: false,
  })
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
  await h.setClientScopes(['read', 'suggest', 'publish'])
})

const BODY = ['Pickup moves around the holidays.', '', markerText('inline-b')].join('\n')
const heldDraft = (extra: Record<string, unknown> = {}) =>
  h.heldDraft({ bodyMarkdown: BODY, ...extra })

type Doc = Record<string, unknown> & {
  content?: { root?: { children?: unknown[] } }
  meta?: Record<string, unknown>
}
const stored = async (id: number) => (await h.stored('posts', id)) as unknown as Doc
const place = (args: Record<string, unknown>, key = PUBLISHER) =>
  h.mcp.tool('setDraftPictures', args, key)

/** Calls the tool and checks it is refused with `words`, and the item is as it was. */
async function expectRefused(
  id: number,
  args: Record<string, unknown>,
  words: string,
  key?: string,
) {
  const before = await stored(id)
  const result = await place(args, key)
  expect(result.isError).toBe(true)
  expect(result.text).toContain(words)
  const after = await stored(id)
  expect(after.heroImage).toBe(before.heroImage)
  expect(after.content).toEqual(before.content)
  expect(after.publishDecision).toBe(before.publishDecision)
}

describe('setDraftPictures', () => {
  it('puts library pictures on the caller’s own waiting draft and records one line', async () => {
    const item = await heldDraft()
    const result = await place({ ...item, pictures: ['cover-a', 'inline-b'] })
    expect(result.isError, result.text).toBe(false)
    expect(JSON.parse(result.text)).toEqual({
      status: 'pictures-set',
      collection: 'posts',
      id: item.id,
      cover: 'cover-a',
      inText: ['inline-b'],
    })
    const doc = await stored(item.id)
    expect(doc).toMatchObject({ _status: 'draft', moderationStatus: 'suggested' })
    expect(doc.heroImage).toBeTypeOf('number')
    expect(doc.meta?.image).toBe(doc.heroImage)
    expect((doc.content?.root?.children ?? []).map(placedOf)).toContain('inline-b')
    expect(String(doc.publishDecision).split('\n').at(-1)).toMatch(
      new RegExp(
        `^Pictures set by the AI agent that filed it \\(agent account ${h.agent.id},.*\\): cover cover-a; in the text: inline-b\\.$`,
      ),
    )
  })

  it('refuses another agent’s draft with the answer a missing one gets', async () => {
    const args = h.item({ runId: OTHER_RUN, bodyMarkdown: BODY })
    const filed = await h.mcp.tool('submitSuggestion', args, OTHER)
    const theirs = JSON.parse(filed.text) as { id: number }
    const title = String(args.title)
    await expectRefused(
      theirs.id,
      { collection: 'posts', id: theirs.id, title, pictures: ['cover-a', 'inline-b'] },
      NOT_OWN_DRAFT,
    )
    // Its own agent may
    const own = await place(
      { collection: 'posts', id: theirs.id, title, pictures: ['cover-a', 'inline-b'] },
      OTHER,
    )
    expect(own.isError).toBe(false)
  })

  it('refuses a live item, and one taken back to the review queue', async () => {
    // No picture line: a draft with one is never published
    const item = await h.heldDraft()
    expect(await h.answerOf('publishItem', item)).toMatchObject({ status: 'published' })
    await expectRefused(item.id, { ...item, pictures: ['cover-a'] }, NOT_OWN_DRAFT)
    expect(await h.answerOf('unpublishItem', item)).toMatchObject({ status: 'unpublished' })
    expect(await stored(item.id)).toMatchObject({ moderationStatus: 'suggested' })
    await expectRefused(item.id, { ...item, pictures: ['cover-a'] }, NOT_OWN_DRAFT)
  })

  it.each([
    [['missing', 'inline-b'], 'no picture named "missing"'],
    [['https://example.com/a.png'], 'Invalid'],
    [[], 'Too small'],
  ])('refuses %j, which is no library list, and changes nothing', async (pictures, words) => {
    const item = await heldDraft()
    await expectRefused(item.id, { ...item, pictures }, words)
  })

  it('makes a review recorded before it stale: the reviewer must read the draft again', async () => {
    const item = await heldDraft()
    const queue = JSON.parse(
      (await h.mcp.tool('findReviewQueue', { limit: 50 }, reviewerToken)).text,
    ) as { items: Array<{ id: number; version: string }> }
    const read = queue.items.find((packet) => packet.id === item.id)
    if (!read) throw new Error('The draft is not in the review queue')
    const review = { ...item, version: read.version, judgment: REVIEWED }
    const kept = await h.mcp.tool('recordReview', review, reviewerToken)
    expect(kept.isError, kept.text).toBe(false)

    const placed = await place({ ...item, pictures: ['cover-a', 'inline-b'] })
    expect(placed.isError, placed.text).toBe(false)
    const again = await h.mcp.tool('recordReview', review, reviewerToken)
    expect(again.isError).toBe(true)
    expect(again.text).toContain('the draft changed after that version was read')
  })

  it('is never offered without suggest', async () => {
    await h.setScopes(['read'])
    try {
      expect((await h.mcp.tools(PUBLISHER)).tools).not.toContain('setDraftPictures')
    } finally {
      await h.setScopes(['read', 'suggest', 'publish'])
    }
  })
})
