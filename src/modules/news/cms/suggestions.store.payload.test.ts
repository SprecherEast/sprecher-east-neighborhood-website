import { ValidationError } from 'payload'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RichTextValue } from '@/platform/lib'
import { refusalCause } from '@/platform/payload/suggestionStore'
import { failAStepAfterSaving, paragraph } from '@/platform/payload/testing/inMemoryPayload'
import { bootSuggestionHarness, suggestedItem } from '@/platform/payload/testing/suggestionHarness'

import { postSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * What the suggestion store does that the contract suite leaves to each store (#1871), on real
 * Payload (in-memory SQLite) with an agent account as the caller: who may file, what a refusal
 * carries, the ids that name nothing, and a save that fails after the row is written. The
 * store is bound to posts here; the contract suites run it for events too.
 */

let h: Awaited<ReturnType<typeof bootSuggestionHarness>>
const FILING = {
  publish: false,
  decision: 'Held for review.',
  agentRunId: 'run-1',
  sourceRunId: null,
}

beforeAll(async () => {
  h = await bootSuggestionHarness('posts')
}, 60_000)

beforeEach(async () => {
  await h.empty()
})

const store = async () => postSuggestions(await h.request())
const suggestion = (n = 1) => suggestedItem(n, h.categoryIds)

async function stored(publish: boolean) {
  const answer = await (await store()).intake.store(suggestion(), { ...FILING, publish })
  if (answer.status !== 'stored') throw new Error('not stored')
  return answer.id
}

describe('filing a suggestion', () => {
  it('stores it as the caller, so a request with no user may not file', async () => {
    const anonymous = { ...(await h.request()), user: null }

    await expect(postSuggestions(anonymous).intake.store(suggestion(), FILING)).rejects.toThrow()
    expect(
      await (await store()).intake.findStored({ externalId: suggestion().externalId }),
    ).toBeNull()
  })

  it('carries the original validation error of a refusal, for the caller to rethrow', async () => {
    const answer = await (
      await store()
    ).intake.store(
      { ...suggestion(), title: '' },
      {
        ...FILING,
        publish: true,
      },
    )

    expect(answer).toEqual({ status: 'refused' })
    expect(refusalCause(answer)).toBeInstanceOf(ValidationError)
  })

  it('refuses a category that is no stored id, and stores nothing', async () => {
    const answer = await (
      await store()
    ).intake.store({ ...suggestion(), categoryIds: ['parks'] }, FILING)

    expect(answer).toEqual({ status: 'refused' })
    expect(refusalCause(answer)).toBeUndefined()
    expect(
      await (await store()).intake.findStored({ externalId: suggestion().externalId }),
    ).toBeNull()
  })

  it('does not let a ticket outlive its create', async () => {
    const { intake } = await store()
    await intake.store(suggestion(), {
      ...FILING,
      publish: true,
      decision: 'Published by the rule.',
    })

    // A second create of another item, filed as held, is not published by the first one's ticket
    const answer = await intake.store(suggestion(2), FILING)

    expect(answer).toMatchObject({ status: 'stored', published: false })
  })
})

describe('reading a body', () => {
  it('gives a refused tag with its reason as data, never an error', async () => {
    const { intake } = await store()

    const reading = await intake.readBody('Text\n\n<Chart />\n')

    expect(reading.ok).toBe(false)
    if (reading.ok) return
    expect(reading.problems.refused).toEqual([
      { tag: 'Chart', reason: expect.stringMatching(/^Invalid <Chart>:/) },
    ])
  })
})

describe('an id that is no stored id', () => {
  it.each(['', '0', '-1', '1.5', '1e3', 'parks', '9007199254740993'])(
    'names nothing: %j',
    async (id) => {
      const { desk, published, intake } = await store()

      expect(await desk.read(id)).toBeNull()
      expect(await desk.publish(id, { decision: 'Published.', approve: true })).toEqual({
        status: 'refused',
      })
      expect(await published.among([id])).toEqual([])
      await expect(intake.hold(id, 'Held.')).rejects.toThrow()
    },
  )

  it('refuses a save whose picture is no stored id, and changes nothing', async () => {
    const id = await stored(false)
    const { desk } = await store()

    const answer = await desk.saveDraft(
      id,
      { title: 'Changed', coverId: 'logo' },
      {
        decision: 'Edited.',
        versionOnly: false,
      },
    )

    expect(answer).toEqual({ status: 'refused' })
    expect((await desk.read(id))?.draft.title).toBe(suggestion().title)
  })
})

describe('what a post keeps of its fields', () => {
  it('reads its card and link-preview text from its search-engine description', async () => {
    const id = await stored(false)
    const { desk } = await store()

    await desk.saveDraft(
      id,
      { summary: 'A new card.', previewTitle: 'A new preview' },
      {
        decision: 'Edited.',
        versionOnly: false,
      },
    )

    expect((await desk.read(id))?.draft).toMatchObject({
      summary: 'A new card.',
      previewSummary: 'A new card.',
      previewTitle: 'A new preview',
      categoryIds: h.categoryIds,
    })
  })

  it('keeps the search tab’s other fields when a save changes one', async () => {
    const id = await stored(false)
    const { desk } = await store()

    await desk.saveDraft(
      id,
      { previewTitle: 'A preview title' },
      {
        decision: 'Edited.',
        versionOnly: false,
      },
    )

    expect((await desk.read(id))?.draft).toMatchObject({
      previewTitle: 'A preview title',
      summary: suggestion().summary,
    })
  })
})

describe('a step after saving that fails', () => {
  it('answers saved, not refreshed, since the row is written', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const restore = failAStepAfterSaving(h.payload, 'posts')

    const answer = await desk
      .publish(id, { decision: 'Published on request.', approve: true })
      .finally(restore)

    expect(answer).toEqual({ status: 'saved', slug: suggestion().slug, refreshed: false })
    expect((await desk.read(id))?.state.liveStatus).toBe('published')
  })

  it('refuses a save the site’s own checks refuse, and records nothing', async () => {
    const id = await stored(false)
    const { desk } = await store()

    const answer = await desk.saveDraft(
      id,
      { title: 'x'.repeat(500) },
      {
        decision: 'Edited.',
        versionOnly: false,
      },
    )

    expect(answer).toEqual({ status: 'refused' })
    const item = await desk.read(id)
    expect(item?.draft.title).toBe(suggestion().title)
    expect(item?.state.publishDecision).toBe(FILING.decision)
  })
})

describe('the version a draft was read at', () => {
  it('changes with each autosave, though Payload rewrites its latest version in place', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const autosave = (title: string) =>
      h.payload.update({
        collection: 'posts',
        id: Number(id),
        data: { title },
        draft: true,
        autosave: true,
        depth: 0,
        overrideAccess: true,
      })
    const versionNow = async () => (await desk.read(id))?.state.latestVersion

    await autosave('First edit')
    const first = await versionNow()
    await autosave('Second edit')
    const second = await versionNow()

    expect(first).toEqual(expect.any(String))
    expect(second).toEqual(expect.any(String))
    expect(second).not.toBe(first)
  })

  it('is null, as is the version before it, when the history cannot be read', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const findVersions = vi
      .spyOn(h.payload, 'findVersions')
      .mockRejectedValueOnce(new Error('no history'))

    const item = await desk.read(id).finally(() => findVersions.mockRestore())

    expect(item?.state).toMatchObject({
      latestVersion: null,
      previousVersionKnown: false,
      previousDecision: null,
    })
  })
})

describe('content staff wrote themselves', () => {
  it('names no source or run, and never waits for review', async () => {
    const { id } = await h.payload.create({
      collection: 'posts',
      data: { title: 'Staff draft', slug: 'staff-draft', content: paragraph('Ours.') },
      draft: true,
      depth: 0,
      overrideAccess: true,
    })
    const { desk } = await store()

    expect((await desk.read(String(id)))?.provenance).toEqual({
      sourceName: null,
      sourceUrl: null,
      externalId: null,
      agentRunId: null,
    })
    expect(await desk.waiting(10)).toEqual([])
  })
})

describe('a body as Markdown', () => {
  it('rejects a body holding a block with no Markdown form, rather than drop it', async () => {
    const { desk } = await store()
    const body = paragraph('Before.') as { root: { children: object[] } }
    body.root.children.push({
      type: 'block',
      version: 2,
      format: '',
      fields: { id: 'b1', blockType: 'banner', blockName: '', style: 'info', content: null },
    })

    await expect(desk.markdownOf(body as unknown as RichTextValue)).rejects.toThrow(
      /no Markdown form/,
    )
  })
})
