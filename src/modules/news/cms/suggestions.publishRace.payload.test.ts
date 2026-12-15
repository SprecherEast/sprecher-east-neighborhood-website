import type { CollectionAfterChangeHook, CollectionBeforeOperationHook } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { lastDecision, TAKEN_BACK_UNREVIEWED } from '@/platform/lib'
import { postSuggestionCases } from '@/platform/payload/testing/suggestionHarness'

import { postSuggestions } from './suggestions'

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * A publish that names the version it read, on real Payload (in-memory SQLite), when something
 * lands between the store's version check and its write, the race a database with no
 * transactions leaves open (#1976): what went live is confirmed, taken back or left, and anything
 * failing after the write answers `liveUnreviewed` rather than throwing.
 */

const { harness, store, stored } = postSuggestionCases(postSuggestions)
const PUBLISHED = { decision: 'Published.', approve: true }

/** Pushes `hook` on the posts' `key` hooks; returns a function that takes it away again. */
function withHook<Hook>(key: 'beforeOperation' | 'afterChange', hook: Hook) {
  const hooks = harness().payload.collections.posts.config.hooks[key] as Hook[]
  hooks.push(hook)
  return () => void hooks.splice(hooks.indexOf(hook), 1)
}

/**
 * Saves `data` as a draft, or publishes it, right as the next publish starts: after the store read
 * the item and before Payload reads the latest version it writes onto.
 */
function landDuringNextPublish(id: string, data: { title: string; _status?: 'published' }) {
  const { payload } = harness()
  let armed = true
  return withHook<CollectionBeforeOperationHook>('beforeOperation', async ({ args, operation }) => {
    const sent = (args as { data?: { _status?: string } }).data
    if (!armed || operation !== 'update' || sent?._status !== 'published') return args
    armed = false
    const draft = data._status !== 'published'
    await payload.update({ collection: 'posts', id: Number(id), data, draft, depth: 0 })
    return args
  })
}

/** Runs `then` once the publisher's own publish has been written, before the desk reads it back. */
const afterPublishWritten = (then: () => void) =>
  withHook<CollectionAfterChangeHook>('afterChange', ({ doc }) => {
    const record = (doc as { publishDecision?: string | null }).publishDecision
    if (doc._status === 'published' && lastDecision(record) === PUBLISHED.decision) then()
    return doc
  })

/** A stored draft, its store, and the version a reviewer read of it. */
async function reviewed() {
  const id = await stored(false)
  const { desk, published } = await store()
  const version = (await desk.read(id))?.state.latestVersion ?? ''
  return { id, desk, published, version }
}

describe('publishing the version that was read, while a save lands', () => {
  it('takes it back at once and answers stale when another version went live', async () => {
    const { id, desk, published, version } = await reviewed()
    const restore = landDuringNextPublish(id, { title: 'Saved meanwhile' })

    const answer = await desk.publish(id, { ...PUBLISHED, version }).finally(restore)

    expect(answer).toEqual({ status: 'stale' })
    const item = await desk.read(id)
    expect(item?.state.liveStatus).toBe('draft')
    expect(item?.state.moderationStatus).toBe('suggested')
    expect(lastDecision(item?.state.publishDecision)).toBe(TAKEN_BACK_UNREVIEWED)
    expect(await published.among([id])).toEqual([])
  })

  it('leaves live, and answers stale, a version someone published in between', async () => {
    const { id, desk, published, version } = await reviewed()
    const restore = landDuringNextPublish(id, { title: 'Published by staff', _status: 'published' })

    const answer = await desk.publish(id, { ...PUBLISHED, version }).finally(restore)

    expect(answer).toEqual({ status: 'stale' })
    expect((await desk.read(id))?.state).toMatchObject({
      liveStatus: 'published',
      liveTitle: 'Published by staff',
    })
    expect(await published.among([id])).toEqual([{ id, title: 'Published by staff' }])
  })

  it('stays published when nothing landed in between', async () => {
    const { id, desk, version } = await reviewed()

    const answer = await desk.publish(id, { ...PUBLISHED, version })

    expect(answer).toMatchObject({ status: 'saved' })
    expect((await desk.read(id))?.state.liveStatus).toBe('published')
  })
})

describe('anything failing after the write', () => {
  it('answers liveUnreviewed, live, when the take-back is refused', async () => {
    const { id, desk, version } = await reviewed()
    const restoreSave = landDuringNextPublish(id, { title: 'Saved meanwhile' })
    const restoreRefusal = withHook<CollectionBeforeOperationHook>(
      'beforeOperation',
      ({ args }) => {
        const sent = (args as { data?: { publishDecision?: string } }).data
        if (lastDecision(sent?.publishDecision) === TAKEN_BACK_UNREVIEWED)
          throw new Error('refused')
        return args
      },
    )

    const answer = await desk
      .publish(id, { ...PUBLISHED, version })
      .finally(() => (restoreSave(), restoreRefusal()))

    expect(answer).toEqual({ status: 'liveUnreviewed' })
    expect((await desk.read(id))?.state).toMatchObject({
      liveStatus: 'published',
      title: 'Saved meanwhile',
    })
  })

  it('answers liveUnreviewed, live, when the history can’t be read after the write', async () => {
    const { id, desk, version } = await reviewed()
    const { payload } = harness()
    const findVersions = payload.findVersions.bind(payload)
    let failing = false
    const spy = vi
      .spyOn(payload, 'findVersions')
      .mockImplementation((args) =>
        failing ? Promise.reject(new Error('down')) : findVersions(args),
      )
    const restore = afterPublishWritten(() => (failing = true))

    const answer = await desk.publish(id, { ...PUBLISHED, version }).finally(restore)
    spy.mockRestore()

    expect(answer).toEqual({ status: 'liveUnreviewed' })
    expect((await desk.read(id))?.state.liveStatus).toBe('published')
  })

  it('answers liveUnreviewed, live, when the item can’t be read to take it back', async () => {
    const { id, desk, version } = await reviewed()
    const { payload } = harness()
    const findByID = payload.findByID.bind(payload)
    let failing = false
    const spy = vi
      .spyOn(payload, 'findByID')
      .mockImplementation((args) => (failing ? Promise.reject(new Error('down')) : findByID(args)))
    const restoreSave = landDuringNextPublish(id, { title: 'Saved meanwhile' })
    const restoreFail = afterPublishWritten(() => (failing = true))

    const answer = await desk
      .publish(id, { ...PUBLISHED, version })
      .finally(() => (restoreSave(), restoreFail()))
    spy.mockRestore()

    expect(answer).toEqual({ status: 'liveUnreviewed' })
    expect((await desk.read(id))?.state.liveStatus).toBe('published')
  })
})
