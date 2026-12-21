import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { describeDecision, HOLD } from '../../domain/publishRule'
import {
  bootPublishRule,
  type PublishRuleHarness,
  ROUTINE,
  SUGGESTER,
} from '../../testing/publishRuleHarness'

// The site refreshes its pages after a save, which needs Next.js; here it is a no-op
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * Filing never publishes (#2040, decision 0029), over real MCP requests to Payload on in-memory
 * SQLite: with every condition the publish rule (#1502) reads in place (the site-wide switch on,
 * the category listed, a client with the publish scope, an official source and a complete routine
 * judgment), `submitSuggestion` still stores a held draft with the fixed reason, never publishes and
 * never even tries to. Take any condition away and nothing changes. The rule itself is the
 * publisher's alone (#1976), pinned in `domain/publishRule.test.ts`. Injection attempts and
 * existing content: `publishRuleInjection.payload.test.ts`.
 */

/** What every filed item records: kept by filing, whatever it says or holds. */
const FILED = describeDecision({ publish: false, reasons: [HOLD.filed] })

let h: PublishRuleHarness

beforeAll(async () => {
  h = await bootPublishRule()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(true)
  await h.setScopes(['read', 'suggest', 'publish'])
})

describe('with every condition of the publish rule in place', () => {
  it('stores a post as a held draft with the fixed reason', async () => {
    const answer = await h.answerOf(h.item())
    expect(answer).toMatchObject({ status: 'created', published: false })
    const doc = await h.stored('posts', answer.id)
    expect(doc).toMatchObject({ _status: 'draft', moderationStatus: 'suggested' })
    expect(doc.publishDecision).toBe(FILED)
    expect(await h.isPublished('posts', answer.id)).toBe(false)
  })

  it('stores an event as a held draft too', async () => {
    const event = h.item({
      collection: 'events',
      startsAt: '2026-12-26T07:00:00-06:00',
      endsAt: null,
      allDay: true,
    })
    await h.expectDraft(event, FILED)
  })

  it('never tries to publish: every save it makes is a draft', async () => {
    const hooks = h.payload.collections.posts.config.hooks
    const saved: unknown[] = []
    const watch = ({ data }: { data: { _status?: unknown } }) => {
      saved.push(data._status)
      return data
    }
    hooks.beforeChange = [...(hooks.beforeChange ?? []), watch]
    try {
      await h.expectDraft(h.item(), FILED)
      expect(saved.length).toBeGreaterThan(0)
      expect(saved).not.toContain('published')
    } finally {
      hooks.beforeChange = hooks.beforeChange.filter((hook) => hook !== watch)
    }
  })

  it('keeps the draft and its decision away from the agent and the public', async () => {
    const { id } = await h.answerOf(h.item())
    const read = { collection: 'posts', id, draft: true, overrideAccess: false } as const
    await expect(h.payload.findByID({ ...read, user: h.agent })).rejects.toThrow()
    await expect(h.payload.findByID(read)).rejects.toThrow()
  })

  it('lets no one write the decision, staff included: only the server sets it', async () => {
    const { id } = await h.answerOf(h.item())
    const asStaff = { user: h.admin, overrideAccess: false, context: NO_REVALIDATE } as const
    const forged = 'Published by the publish rule: changed by hand.'
    await h.payload.update({
      collection: 'posts',
      id,
      data: { publishDecision: forged },
      draft: true,
      ...asStaff,
    })
    expect((await h.stored('posts', id)).publishDecision).toBe(FILED)
    const own = await h.payload.create({
      collection: 'posts',
      data: { title: 'Staff post', content: paragraph('Text.'), publishDecision: forged },
      draft: true,
      ...asStaff,
    })
    expect((await h.stored('posts', own.id)).publishDecision ?? null).toBeNull()
  })
})

describe('whatever the rule would have said, the same held draft', () => {
  it.each([
    ['a client without the publish scope', {}, SUGGESTER],
    ['a category that is not listed', { categories: ['trash-recycling', 'politics'] }, undefined],
    [
      'a link off its source’s site',
      { sourceUrl: 'https://example.com/looks-official' },
      undefined,
    ],
    ['a judgment that is not routine', { judgment: { ...ROUTINE, verdict: 'safety' } }, undefined],
    ['no judgment', { judgment: undefined }, undefined],
  ])('with %s', async (_, extra, apiKey) => {
    await h.expectDraft(h.item(extra), FILED, apiKey)
  })

  it('with the site-wide switch off', async () => {
    await h.setSwitch(false)
    await h.expectDraft(h.item(), FILED)
  })

  it('keeps the settings admin-only: an agent can neither read nor change them', async () => {
    const as = { user: h.agent, overrideAccess: false } as const
    await expect(h.payload.findGlobal({ slug: 'publish-rule-settings', ...as })).rejects.toThrow()
    await expect(
      h.payload.updateGlobal({
        slug: 'publish-rule-settings',
        data: { directPublishing: true },
        ...as,
      }),
    ).rejects.toThrow()
  })
})

describe('storing once', () => {
  it('answers duplicate for the same source id or fingerprint, and stores one draft', async () => {
    const first = h.item()
    const held = await h.answerOf(first)
    expect(await h.answerOf({ ...first, title: 'Changed title' })).toEqual({
      status: 'duplicate',
      id: held.id,
    })
    expect(
      await h.answerOf({ ...h.item(), contentHash: first.contentHash, title: 'Another title' }),
    ).toEqual({ status: 'duplicate', id: held.id })
    const rows = await h.payload.count({
      collection: 'posts',
      where: { externalId: { equals: first.externalId } },
      overrideAccess: true,
    })
    expect(rows.totalDocs).toBe(1)
    expect(await h.stored('posts', held.id)).toMatchObject({ _status: 'draft', title: first.title })
  })
})
