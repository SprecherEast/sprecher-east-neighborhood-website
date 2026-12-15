import { NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import type { PublishOnRequestHarness } from './publishOnRequestHarness'

type Collection = 'posts' | 'events'

/**
 * Live content for the tests of `draftRevision` (#1488), on the owner's-word harness: a post or
 * event staff wrote and published, its live and latest versions, and a call to the tool. Takes the
 * harness lazily, since the tests boot it in `beforeAll`.
 */
export function revisionFixtures(harness: () => PublishOnRequestHarness) {
  const asStaff = () =>
    ({ user: harness().admin, overrideAccess: false, context: NO_REVALIDATE }) as const

  /** A post or event staff wrote and published, as live content is. */
  async function liveItem(collection: Collection, extra: Record<string, unknown> = {}) {
    const h = harness()
    const n = h.unique()
    const title = collection === 'posts' ? `Door Creek skating ${n}` : `Data center talk ${n}`
    const data = {
      title,
      content: paragraph('Skate rental is five dollars.'),
      ...(collection === 'posts'
        ? { meta: { description: 'Skating at Door Creek.' } }
        : {
            date: '2026-12-20T00:00:00.000Z',
            timeStart: '6:00 PM',
            description: 'A talk about the data center plan.',
            registrationUrl: 'https://example.com/old-link',
          }),
      ...extra,
    }
    const doc = await h.payload.create({ collection, data, draft: true, ...asStaff() } as never)
    await h.payload.update({ collection, id: doc.id, data: { _status: 'published' }, ...asStaff() })
    return { collection, id: doc.id as number, title }
  }

  /** The live version, as a visitor reads it. */
  const live = async (collection: Collection, id: number) =>
    (await harness().payload.findByID({
      collection,
      id,
      depth: 0,
      overrideAccess: false,
    })) as unknown as Record<string, unknown>

  /** The latest version, a pending revision included. */
  const latest = async (collection: Collection, id: number) =>
    (await harness().stored(collection, id)) as unknown as Record<string, unknown>

  const revise = (item: { collection: string; id: number; title: string }, changes: object) =>
    harness().call('draftRevision', { ...item, changes })

  return { liveItem, live, latest, revise }
}
