import type { CollectionConfig, PayloadRequest } from 'payload'

import type { ContentChange, ContentChanged } from '@/platform/lib'

/** A port that hears nothing, for tests that build a collection without looking at its saves. */
export const NOWHERE: ContentChanged = { announce: () => {} }

type Doc = { id: number; slug: string; _status: 'draft' | 'published' }
const doc = (slug: string, _status: Doc['_status']): Doc => ({ id: 7, slug, _status })

/**
 * What a collection's own `afterChange` and `afterDelete` hooks announce through the Content
 * changed port (#1765), case by case: a published save, a published rename, a take-back to draft,
 * a draft never published, a seed save and a delete. Each area's collection test compares it with
 * what that kind of content should announce.
 */
export function announcementsOf(create: (port: ContentChanged) => CollectionConfig) {
  let heard: ContentChange[] = []
  const { hooks = {} } = create({ announce: (change) => void heard.push(change) })
  const req = (context: Record<string, unknown> = {}) =>
    ({ payload: { logger: { info: () => {} } }, context }) as unknown as PayloadRequest
  const record = (run: () => unknown) => {
    heard = []
    run()
    return heard
  }
  const save = (now: Doc, before: Doc, context?: Record<string, unknown>) =>
    record(() =>
      hooks.afterChange?.forEach((hook) =>
        hook({
          doc: now,
          previousDoc: before,
          req: req(context),
          collection: {} as never,
          context: {},
          data: {},
          operation: 'update',
        }),
      ),
    )
  return {
    published: save(doc('potluck', 'published'), doc('potluck', 'draft')),
    renamed: save(doc('potluck', 'published'), doc('old-potluck', 'published')),
    takenBack: save(doc('draft-name', 'draft'), doc('potluck', 'published')),
    draft: save(doc('potluck', 'draft'), doc('potluck', 'draft')),
    seed: save(doc('potluck', 'published'), doc('potluck', 'draft'), { disableRevalidate: true }),
    deleted: record(() =>
      hooks.afterDelete?.forEach((hook) =>
        hook({
          doc: doc('potluck', 'published'),
          id: 7,
          req: req(),
          collection: {} as never,
          context: {},
        }),
      ),
    ),
  }
}
