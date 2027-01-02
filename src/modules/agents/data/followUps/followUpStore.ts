import type { PayloadRequest } from 'payload'

import type { FollowUp } from '@/payload-types'
import { documentHref } from '@/platform/lib/documentHref'
import { toStoredDay } from '@/platform/payload/storedDay'
import { toItemId, toStoredId, toStoredIds } from '@/platform/payload/storedId'

import type { FollowUpStore } from '../../domain/followUpPorts'
import {
  FOLLOW_UPS,
  type NewFollowUp,
  type OpenFollowUp,
  type TimelineFollowUp,
} from '../../domain/followUps'

/*
 * The follow-ups list on Payload (#2284), for one request: written and read as the server, past
 * access, since an agent reaches it only through its two tools, and each query passes `req`, so it
 * runs inside the call that asked. An item's title and path are given only while it is published,
 * so a draft's never reach an agent. No `server-only` guard: `cms.ts` loads it through
 * `data/adapter.ts` for `payload.config.ts`, which the Payload command line loads outside Next.js.
 */

/** What the list reads of an item: nothing of its text. */
const ITEM = { title: true, slug: true, _status: true } as const

/** The day of a stored one. */
const toDay = (stored: string) => stored.slice(0, 10)

/** The stored id of an item or follow-up; an id the store never gave is refused. */
function stored(id: string): number {
  const value = toStoredId(id)
  if (value === null) throw new Error('A follow-up is named by an id the store never gave.')
  return value
}

function toOpenItem(item: FollowUp['item']): OpenFollowUp['item'] {
  if (!item) return null
  const { relationTo: collection, value } = item
  if (typeof value === 'number') return { collection, id: toItemId(value), title: null, path: null }
  const published = value._status === 'published'
  return {
    collection,
    id: toItemId(value.id),
    title: published ? value.title : null,
    path: published ? documentHref(collection, value.slug) : null,
  }
}

const toOpen = (doc: FollowUp): OpenFollowUp => ({
  id: toItemId(doc.id),
  check: doc.check,
  lookAt: doc.lookAt,
  nextLook: toDay(doc.nextLook),
  expected: doc.expected ?? null,
  item: toOpenItem(doc.item),
  note: doc.note ?? null,
  milestone: doc.milestone ?? null,
  lastDay: doc.lastDay ?? null,
  lastLookedAt: doc.lastLookedAt ?? null,
})

/** The follow-ups list as the server keeps it, inside the request `req`. */
export const payloadFollowUps = (req: PayloadRequest): FollowUpStore => {
  const asServer = { collection: FOLLOW_UPS, depth: 0, overrideAccess: true, req } as const

  return {
    async open() {
      const { docs } = await req.payload.find({
        ...asServer,
        where: { status: { equals: 'open' } },
        sort: ['nextLook', 'id'],
        pagination: false,
        depth: 1,
        populate: { posts: ITEM, events: ITEM, pages: ITEM },
      })
      return docs.map(toOpen)
    },

    async exists(id) {
      const value = toStoredId(id)
      if (value === null) return false
      const { totalDocs } = await req.payload.count({
        collection: FOLLOW_UPS,
        where: { id: { equals: value } },
        overrideAccess: true,
        req,
      })
      return totalDocs > 0
    },

    async isPublished({ collection, id }) {
      const value = toStoredId(id)
      if (value === null) return false
      const { totalDocs } = await req.payload.count({
        collection,
        where: { and: [{ id: { equals: value } }, { _status: { equals: 'published' } }] },
        overrideAccess: true,
        req,
      })
      return totalDocs > 0
    },

    async add({ item, nextLook, ...followUp }: NewFollowUp | TimelineFollowUp) {
      const { id } = await req.payload.create({
        ...asServer,
        data: {
          ...followUp,
          nextLook: toStoredDay(nextLook),
          item: item && { relationTo: item.collection, value: stored(item.id) },
          status: 'open',
        },
      })
      return toItemId(id)
    },

    async look(id, { nextLook, ...changes }, at) {
      await req.payload.update({
        ...asServer,
        id: stored(id),
        data: {
          ...changes,
          ...(nextLook === undefined ? {} : { nextLook: toStoredDay(nextLook) }),
          lastLookedAt: at,
        },
      })
    },

    async ofTimelines() {
      const { docs } = await req.payload.find({
        ...asServer,
        where: { milestone: { exists: true } },
        select: { milestone: true, lookAt: true, lastDay: true },
        pagination: false,
      })
      return docs.flatMap(({ id, milestone, lookAt, lastDay }) =>
        milestone ? [{ id: toItemId(id), milestone, lookAt, lastDay: lastDay ?? null }] : [],
      )
    },

    async correct(id, { lookAt, lastDay }) {
      await req.payload.update({ ...asServer, id: stored(id), data: { lookAt, lastDay } })
    },

    async ofItem({ collection, id }) {
      const value = toStoredId(id)
      if (value === null) return []
      const { docs } = await req.payload.find({
        ...asServer,
        where: {
          and: [
            { 'item.relationTo': { equals: collection } },
            { 'item.value': { equals: value } },
          ],
        },
        select: {},
        pagination: false,
      })
      return docs.map((doc) => toItemId(doc.id))
    },

    async remove(ids) {
      const named = toStoredIds(ids)
      if (named.length === 0) return
      const { errors } = await req.payload.delete({ ...asServer, where: { id: { in: named } } })
      if (errors.length > 0) throw new Error(`${errors.length} follow-ups not removed`)
    },
  }
}
