import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { ContentChange } from '@/platform/lib/contentChanged'

import {
  announceEveryChange,
  announcePublishedChanges,
  type ContentChangeHooks,
} from './contentChangeHooks'

const KIND = { area: 'events', type: 'event' } as const

function listen() {
  const heard: ContentChange[] = []
  return { heard, port: { announce: (change: ContentChange) => void heard.push(change) } }
}

const req = (context: Record<string, unknown> = {}, payload: Record<string, unknown> = {}) =>
  ({
    payload: { logger: { info: vi.fn(), warn: vi.fn() }, ...payload },
    context,
  }) as unknown as PayloadRequest

type Doc = { id?: number; slug?: string | null; _status?: 'draft' | 'published' | null }
const doc = (slug: string, _status: Doc['_status']): Doc => ({ id: 7, slug, _status })

function save(
  hooks: ContentChangeHooks,
  now: Doc,
  before?: Doc,
  context?: Record<string, unknown>,
) {
  return hooks.afterChange[0]({
    doc: now,
    previousDoc: before,
    req: req(context),
    collection: {} as never,
    context: {},
    data: {},
    operation: 'update',
  })
}

const remove = (hooks: ContentChangeHooks, gone: Doc, context?: Record<string, unknown>) =>
  hooks.afterDelete[0]({
    doc: gone,
    id: 7,
    req: req(context),
    collection: {} as never,
    context: {},
  })

describe('announcePublishedChanges', () => {
  it('announces a first publish at its slug, with the item, and returns the document', async () => {
    const { heard, port } = listen()
    const now = doc('potluck', 'published')

    expect(await save(announcePublishedChanges(port, KIND), now, doc('potluck', 'draft'))).toBe(now)
    expect(heard).toEqual([{ ...KIND, id: 'potluck', itemId: '7' }])
  })

  it('announces a published item saved again at its slug without the item', async () => {
    const { heard, port } = listen()

    await save(
      announcePublishedChanges(port, KIND),
      doc('potluck', 'published'),
      doc('potluck', 'published'),
    )

    expect(heard).toEqual([{ ...KIND, id: 'potluck' }])
  })

  it('names the earlier slug and the item when a published item is renamed', async () => {
    const { heard, port } = listen()

    await save(
      announcePublishedChanges(port, KIND),
      doc('new', 'published'),
      doc('old', 'published'),
    )

    expect(heard).toEqual([{ ...KIND, id: 'new', previousId: 'old', itemId: '7' }])
  })

  it('hands the request to the listener, so it can store in the same transaction', async () => {
    const asked: unknown[] = []
    const port = {
      announce: (_change: ContentChange, request?: unknown) => void asked.push(request),
    }
    const saved = req()

    await announcePublishedChanges(port, KIND).afterChange[0]({
      doc: doc('new', 'published'),
      previousDoc: doc('old', 'published'),
      req: saved,
      collection: {} as never,
      context: {},
      data: {},
      operation: 'update',
    })

    expect(asked).toEqual([saved])
  })

  it('waits for a listener that is still working', async () => {
    const heard: string[] = []
    const port = {
      announce: async () => {
        await Promise.resolve()
        heard.push('done')
      },
    }

    await save(announcePublishedChanges(port, KIND), doc('a', 'published'), doc('a', 'published'))

    expect(heard).toEqual(['done'])
  })

  // A throw would stop the hooks Payload runs after this one, the search sync among them (#1670)
  it('logs a listener that fails as a warning and still hands back the document', async () => {
    const error = new Error('The pages could not be refreshed.')
    const port = { announce: () => Promise.reject(error) }
    const saved = req()
    const now = doc('potluck', 'published')

    const back = await announcePublishedChanges(port, KIND).afterChange[0]({
      doc: now,
      previousDoc: doc('potluck', 'published'),
      req: saved,
      collection: { slug: 'events' } as never,
      context: {},
      data: {},
      operation: 'update',
    })

    expect(back).toBe(now)
    expect(saved.payload.logger.warn).toHaveBeenCalledWith(
      { err: error, collection: 'events', id: 'potluck' },
      expect.stringContaining('events potluck'),
    )
  })

  it('logs a failed announcement of a delete too, and still hands back the document', async () => {
    const port = { announce: () => Promise.reject(new Error('The pages could not be refreshed.')) }
    const gone = doc('potluck', 'published')

    expect(await remove(announcePublishedChanges(port, KIND), gone)).toBe(gone)
  })

  it('does not name a slug visitors never saw', () => {
    const { heard, port } = listen()

    save(announcePublishedChanges(port, KIND), doc('new', 'published'), doc('old', 'draft'))

    expect(heard).toEqual([{ ...KIND, id: 'new', itemId: '7' }])
  })

  it('announces the address visitors knew when a published item goes back to draft', () => {
    const { heard, port } = listen()

    save(announcePublishedChanges(port, KIND), doc('new', 'draft'), doc('old', 'published'))

    expect(heard).toEqual([{ ...KIND, id: 'old' }])
  })

  it('stays quiet for a draft that was never published, and for the seed', () => {
    const { heard, port } = listen()
    const hooks = announcePublishedChanges(port, KIND)

    save(hooks, doc('potluck', 'draft'), doc('potluck', 'draft'))
    save(hooks, doc('potluck', 'published'), doc('potluck', 'draft'), { disableRevalidate: true })
    remove(hooks, doc('potluck', 'published'), { disableRevalidate: true })

    expect(heard).toEqual([])
  })

  it('compares a publish with the last published slug, not the autosaved draft', async () => {
    const { heard, port } = listen()
    const hooks = announcePublishedChanges(port, KIND)
    const findByID = vi.fn(async () => doc('old', 'published'))
    const publishing = req({}, { findByID })

    await hooks.beforeOperation[0]({
      args: { id: 7, data: { _status: 'published' }, req: publishing },
      collection: { slug: 'events' },
      operation: 'update',
      req: publishing,
    })
    await hooks.afterChange[0]({
      doc: doc('new', 'published'),
      previousDoc: doc('new', 'draft'),
      req: publishing,
      collection: { slug: 'events' } as never,
      context: publishing.context,
      data: {},
      operation: 'update',
    })

    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'events', id: 7, draft: false, req: publishing }),
    )
    expect(heard).toEqual([{ ...KIND, id: 'new', previousId: 'old', itemId: '7' }])
  })

  it('reads nothing ahead of a save that does not publish', async () => {
    const findByID = vi.fn()
    const saving = req({}, { findByID })
    const { port } = listen()
    const before = announcePublishedChanges(port, KIND).beforeOperation[0]

    for (const args of [
      { id: 7, data: { _status: 'draft' }, req: saving },
      { data: { _status: 'published' }, req: saving },
    ]) {
      await before({
        args,
        collection: { slug: 'events' },
        operation: 'update',
        req: saving,
      })
    }
    await before({
      args: { data: { _status: 'published' }, req: saving },
      collection: { slug: 'events' },
      operation: 'create',
      req: saving,
    })

    expect(findByID).not.toHaveBeenCalled()
  })

  it('announces a delete at its slug, published or not', () => {
    const { heard, port } = listen()
    const hooks = announcePublishedChanges(port, KIND)

    remove(hooks, doc('potluck', 'draft'))

    expect(heard).toEqual([{ ...KIND, id: 'potluck' }])
  })

  it('reads a missing slug as empty', () => {
    const { heard, port } = listen()

    remove(announcePublishedChanges(port, KIND), { id: 7, slug: null })

    expect(heard).toEqual([{ ...KIND, id: '' }])
  })
})

describe('announceEveryChange', () => {
  const FAQ = { area: 'directory', type: 'faq' } as const

  it('announces every save and delete by id, drafts included', () => {
    const { heard, port } = listen()
    const hooks = announceEveryChange(port, FAQ)

    save(hooks, doc('q', 'draft'))
    remove(hooks, doc('q', 'draft'))

    expect(heard).toEqual([
      { ...FAQ, id: '7' },
      { ...FAQ, id: '7' },
    ])
  })

  it('stays quiet for the seed', () => {
    const { heard, port } = listen()
    const hooks = announceEveryChange(port, FAQ)

    save(hooks, doc('q', 'published'), undefined, { disableRevalidate: true })
    remove(hooks, doc('q', 'published'), { disableRevalidate: true })

    expect(heard).toEqual([])
  })
})
