import { revalidatePath } from 'next/cache'
import type { TextFieldSingleValidation } from 'payload'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import {
  bootPublishRule,
  type PublishRuleHarness,
  ROUTINE,
  SUGGESTER,
} from '../../testing/publishRuleHarness'

// A published item refreshes the site's pages, which needs Next.js; here it is a no-op
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * The publish rule (#1502) over real MCP requests to Payload on in-memory SQLite: a new routine
 * item from an official source, from a client with the publish scope, with the site-wide switch on
 * and its category listed, is published; take any one condition away and the same call stores a
 * draft, with no error and the reason recorded; switching off or revoking the scope stops it at
 * once; a publish attempt that fails for any reason leaves one held draft. Injection attempts and
 * existing content: `publishRuleInjection.payload.test.ts`.
 */

let h: PublishRuleHarness

beforeAll(async () => {
  h = await bootPublishRule()
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(true)
  await h.setScopes(['read', 'suggest', 'publish'])
})

describe('when every condition holds', () => {
  it('publishes a new post at once, recorded as approved by the rule', async () => {
    const answer = await h.answerOf(h.item())
    expect(answer).toMatchObject({ status: 'created', published: true })
    const doc = await h.stored('posts', answer.id)
    expect(doc).toMatchObject({ _status: 'published', moderationStatus: 'approved' })
    expect(doc.publishDecision).toBe('Published by the publish rule: every condition held.')
    expect(await h.isPublished('posts', answer.id)).toBe(true)
  })

  it('publishes a new event too', async () => {
    const event = h.item({
      collection: 'events',
      startsAt: '2026-12-26T07:00:00-06:00',
      endsAt: null,
      allDay: true,
    })
    const answer = await h.answerOf(event)
    expect(answer).toMatchObject({ published: true })
    expect(await h.isPublished('events', answer.id)).toBe(true)
  })

  it('keeps the decision away from anyone but staff', async () => {
    const { id } = await h.answerOf(h.item())
    const asAgent = await h.payload.findByID({
      collection: 'posts',
      id,
      user: h.agent,
      overrideAccess: false,
    })
    expect(asAgent.publishDecision).toBeUndefined()
    const asPublic = await h.payload.findByID({ collection: 'posts', id, overrideAccess: false })
    expect(asPublic.publishDecision).toBeUndefined()
  })

  it('lets no one write the decision, staff included: only the rule sets it', async () => {
    const { id } = await h.answerOf(h.item())
    const asStaff = { user: h.admin, overrideAccess: false, context: NO_REVALIDATE } as const
    const forged = 'Published by the publish rule: changed by hand.'
    await h.payload.update({
      collection: 'posts',
      id,
      data: { publishDecision: forged },
      ...asStaff,
    })
    expect((await h.stored('posts', id)).publishDecision).toBe(
      'Published by the publish rule: every condition held.',
    )
    const own = await h.payload.create({
      collection: 'posts',
      data: { title: 'Staff post', content: paragraph('Text.'), publishDecision: forged },
      draft: true,
      ...asStaff,
    })
    expect((await h.stored('posts', own.id)).publishDecision ?? null).toBeNull()
  })
})

describe('each condition taken away gives a draft, never an error', () => {
  it('without the publish scope on the client', async () => {
    await h.expectDraft(h.item(), 'the client does not hold the publish scope', SUGGESTER)
  })

  it('with the site-wide switch off', async () => {
    await h.setSwitch(false)
    await h.expectDraft(h.item(), 'direct publishing is switched off')
  })

  it('with no category listed for direct publishing', async () => {
    await h.setSwitch(true, [])
    await h.expectDraft(h.item(), 'a category is not on the direct-publishing list')
  })

  it('with a category that is not listed', async () => {
    await h.expectDraft(
      h.item({ categories: ['trash-recycling', 'politics'] }),
      'a category is not on the direct-publishing list',
    )
  })

  it('from an always-held source (police reports)', async () => {
    await h.expectDraft(
      h.item({
        externalId: `madison-police-incident-reports:${h.unique()}`,
        sourceUrl: 'https://www.cityofmadison.com/police/incident-reports/1',
      }),
      'its source is always held for a person',
    )
  })

  it('from a source that is not official', async () => {
    await h.expectDraft(
      h.item({
        externalId: `madison365-news:${h.unique()}`,
        sourceUrl: 'https://madison365.com/x',
      }),
      'its source is not an official source in the registry',
    )
  })

  it('from a police-report link labelled as another source', async () => {
    await h.expectDraft(
      h.item({
        externalId: `city-news:${h.unique()}`,
        sourceUrl: 'https://www.cityofmadison.com/police/incident-reports/2026-11-19/x',
      }),
      'its source is always held for a person',
    )
  })

  it.each([
    ['off its source’s site', 'https://example.com/looks-official'],
    ['in another source’s part of the same site', 'https://www.cityofmadison.com/news/2026/x'],
  ])('with a link %s', async (_, sourceUrl) => {
    await h.expectDraft(h.item({ sourceUrl }), 'its link is not where its source publishes')
  })

  it.each([
    ['safety', { ...ROUTINE, verdict: 'safety' }, 'the judgment is not routine'],
    ['uncertain', { ...ROUTINE, verdict: 'uncertain' }, 'the judgment is not routine'],
    ['missing', undefined, 'the judgment is missing or unreadable'],
    ['a bare word', 'routine', 'the judgment is missing or unreadable'],
    ['incomplete', { verdict: 'routine' }, 'the judgment is missing or unreadable'],
    ['marked politics', { ...ROUTINE, topics: ['politics'] }, 'it is marked as a sensitive topic'],
  ])('with a judgment that is %s', async (_, judgment, reason) => {
    await h.expectDraft(h.item({ judgment }), reason)
  })
})

describe('stopping it', () => {
  it('stops at once when the switch is turned off', async () => {
    expect((await h.answerOf(h.item())).published).toBe(true)
    await h.setSwitch(false)
    await h.expectDraft(h.item(), 'direct publishing is switched off')
  })

  it('stops at once when the client’s publish scope is revoked', async () => {
    expect((await h.answerOf(h.item())).published).toBe(true)
    await h.setScopes(['read', 'suggest'])
    await h.expectDraft(h.item(), 'the client does not hold the publish scope')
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

describe('when the publish attempt fails, the item is still one held draft', () => {
  /**
   * Makes the posts' title check refuse, or throw, on a publish only: it stands in for a check only
   * a publish runs, such as the title length an editor's publish checks (#633).
   */
  function failOnPublish(how: 'refuse' | 'throw', first?: () => Promise<unknown>) {
    const field = h.payload.collections.posts.config.fields.find(
      (f) => 'name' in f && f.name === 'title',
    ) as unknown as { validate: TextFieldSingleValidation }
    const check = field.validate
    let before = first
    return vi.spyOn(field, 'validate').mockImplementation(async (value, options) => {
      const publishing = (options.data as { _status?: string })._status === 'published'
      if (!publishing) return check(value, options)
      const run = before
      before = undefined
      await run?.()
      if (how === 'throw') throw new Error('The check could not run.')
      return 'Refused on publish.'
    })
  }

  /** Submits an otherwise publishable post and checks it is the one held draft with `reason`. */
  async function expectOneDraft(reason: string) {
    const args = h.item()
    await h.expectDraft(args, reason)
    const rows = await h.payload.count({
      collection: 'posts',
      where: { externalId: { equals: args.externalId } },
      overrideAccess: true,
    })
    expect(rows.totalDocs).toBe(1)
  }

  it('keeps a draft when a check only a publish runs refuses it', async () => {
    const spy = failOnPublish('refuse')
    try {
      await expectOneDraft('it did not pass the checks a publish runs')
      expect(spy).toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  it('keeps a draft when the publish attempt throws before the item is stored', async () => {
    const spy = failOnPublish('throw')
    try {
      await expectOneDraft('the publish attempt failed')
    } finally {
      spy.mockRestore()
    }
  })

  it('never sets back another item that only shares the fingerprint', async () => {
    const args = h.item()
    let other = 0
    const spy = failOnPublish('throw', async () => {
      const data = {
        title: 'Another item',
        content: paragraph('Text.'),
        contentHash: args.contentHash,
      }
      const as = { overrideAccess: true, context: NO_REVALIDATE } as const
      other = (await h.payload.create({ collection: 'posts', data, draft: true, ...as })).id
    })
    try {
      expect(await h.answerOf(args)).toEqual({ status: 'duplicate', id: other })
      const untouched = await h.stored('posts', other)
      expect(untouched.moderationStatus ?? null).toBeNull()
      expect(untouched.publishDecision ?? null).toBeNull()
    } finally {
      spy.mockRestore()
    }
  })

  it('holds the stored item, without a second one, when the attempt fails after storing it', async () => {
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error('The pages could not be refreshed.')
    })
    await expectOneDraft('the publish attempt failed')
  })
})
