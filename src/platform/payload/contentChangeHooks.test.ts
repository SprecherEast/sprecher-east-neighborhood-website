import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { ContentChange } from '@/platform/lib/contentChanged'

import { announceEveryChange, announcePublishedChanges } from './contentChangeHooks'

const KIND = { area: 'events', type: 'event' } as const

function listen() {
  const heard: ContentChange[] = []
  return { heard, port: { announce: (change: ContentChange) => void heard.push(change) } }
}

const req = (context: Record<string, unknown> = {}) =>
  ({ payload: { logger: { info: vi.fn() } }, context }) as unknown as PayloadRequest

type Doc = { id?: number; slug?: string | null; _status?: 'draft' | 'published' | null }
const doc = (slug: string, _status: Doc['_status']): Doc => ({ id: 7, slug, _status })

function save(
  hooks: ReturnType<typeof announcePublishedChanges>,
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

const remove = (
  hooks: ReturnType<typeof announcePublishedChanges>,
  gone: Doc,
  context?: Record<string, unknown>,
) =>
  hooks.afterDelete[0]({
    doc: gone,
    id: 7,
    req: req(context),
    collection: {} as never,
    context: {},
  })

describe('announcePublishedChanges', () => {
  it('announces a published save at its slug, and returns the document', async () => {
    const { heard, port } = listen()
    const now = doc('potluck', 'published')

    expect(await save(announcePublishedChanges(port, KIND), now, doc('potluck', 'draft'))).toBe(now)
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

  it('waits for a listener that is still working, and lets its failure through', async () => {
    const port = { announce: () => Promise.reject(new Error('The address was not saved.')) }

    await expect(
      save(announcePublishedChanges(port, KIND), doc('new', 'published'), doc('old', 'published')),
    ).rejects.toThrow('not saved')
  })

  it('does not name a slug visitors never saw', () => {
    const { heard, port } = listen()

    save(announcePublishedChanges(port, KIND), doc('new', 'published'), doc('old', 'draft'))

    expect(heard).toEqual([{ ...KIND, id: 'new' }])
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
