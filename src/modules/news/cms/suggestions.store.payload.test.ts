import { type CollectionBeforeOperationHook, ValidationError } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { FILING } from '@/platform/lib/testing/suggestionsContractKit'
import { refusalCause } from '@/platform/payload/suggestionStore'
import { failAStepAfterSaving } from '@/platform/payload/testing/inMemoryPayload'
import { postSuggestionCases } from '@/platform/payload/testing/suggestionHarness'

import { postSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * What the suggestion store does that the contract suite leaves to each store (#1871), on real
 * Payload (in-memory SQLite) with an agent account as the caller: who may file, what a refusal
 * carries, the ids that name nothing, and a save that fails after the row is written. The
 * store is bound to posts here; the contract suites run it for events too.
 */

const { harness, store, suggestion, stored } = postSuggestionCases(postSuggestions)

describe('filing a suggestion', () => {
  it('stores it as the caller, so a request with no user may not file', async () => {
    const anonymous = { ...(await harness().request()), user: null }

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
      const { desk, published } = await store()

      expect(await desk.read(id)).toBeNull()
      expect(await desk.publish(id, { decision: 'Published.', approve: true })).toEqual({
        status: 'refused',
      })
      expect(await published.among([id])).toEqual([])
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

describe('a read that fails', () => {
  it('is not taken for an item that is gone: the desk’s read throws, and a publish changes nothing', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const { payload } = harness()
    const failing = () => Promise.reject(new Error('database is locked'))
    vi.spyOn(payload, 'findByID').mockImplementationOnce(failing)

    await expect(desk.read(id)).rejects.toThrow('database is locked')

    vi.spyOn(payload, 'findByID').mockImplementationOnce(failing)
    await expect(desk.publish(id, { decision: 'Published.', approve: true })).rejects.toThrow()
    vi.restoreAllMocks()
    expect((await desk.read(id))?.state.liveStatus).toBe('draft')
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
      categoryIds: harness().categoryIds,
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

describe('publishing the version that was read, while a save lands', () => {
  /**
   * Saves a draft with `title` right as the next publish starts, after the store read the item and
   * before Payload reads the latest version it writes onto: the race a database with no
   * transactions leaves open. Returns a function that takes the hook away again.
   */
  function saveDuringNextPublish(id: string, title: string) {
    const { payload } = harness()
    const hooks = payload.collections.posts.config.hooks.beforeOperation
    let armed = true
    const saveFirst: CollectionBeforeOperationHook = async ({ args, operation }) => {
      const data = (args as { data?: { _status?: string } }).data
      if (!armed || operation !== 'update' || data?._status !== 'published') return args
      armed = false
      await payload.update({
        collection: 'posts',
        id: Number(id),
        data: { title },
        draft: true,
        depth: 0,
        overrideAccess: true,
      })
      return args
    }
    hooks.push(saveFirst)
    return () => hooks.splice(hooks.indexOf(saveFirst), 1)
  }

  it('takes it back at once and answers stale when another version went live', async () => {
    const id = await stored(false)
    const { desk, published } = await store()
    const version = (await desk.read(id))?.state.latestVersion ?? ''
    const restore = saveDuringNextPublish(id, 'Saved meanwhile')

    const answer = await desk
      .publish(id, { decision: 'Published.', approve: true, version })
      .finally(restore)

    expect(answer).toEqual({ status: 'stale' })
    const item = await desk.read(id)
    expect(item?.state.liveStatus).toBe('draft')
    expect(item?.state.moderationStatus).toBe('suggested')
    expect(await published.among([id])).toEqual([])
  })

  it('stays published when nothing landed in between', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const version = (await desk.read(id))?.state.latestVersion ?? ''

    const answer = await desk.publish(id, { decision: 'Published.', approve: true, version })

    expect(answer).toMatchObject({ status: 'saved' })
    expect((await desk.read(id))?.state.liveStatus).toBe('published')
  })
})

describe('a step after saving that fails', () => {
  it('answers saved, not refreshed, since the row is written', async () => {
    const id = await stored(false)
    const { desk } = await store()
    const restore = failAStepAfterSaving(harness().payload, 'posts')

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
