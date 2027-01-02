import type { ItemId } from '@/platform/lib'

import type { FollowUpStore } from '../domain/followUpPorts'
import type {
  FollowUpItem,
  FollowUpStatus,
  NewFollowUp,
  OpenFollowUp,
  TimelineFollowUp,
} from '../domain/followUps'

/** An item the fake knows, as a visitor sees it once published. */
export type KnownItem = FollowUpItem & { title: string; path: string; published: boolean }

type Row = Omit<OpenFollowUp, 'item'> & { item: FollowUpItem | null; status: FollowUpStatus }

const same = (a: FollowUpItem | null, b: FollowUpItem) =>
  a?.collection === b.collection && a.id === b.id

/**
 * The follow-ups' store in memory (#2284), for the use cases' tests. `rows` is what is stored,
 * handled ones too. It passes the same contract as the Payload store (`followUpsContract.ts`).
 */
export function inMemoryFollowUps(
  items: readonly KnownItem[] = [],
): FollowUpStore & { rows: Row[] } {
  const rows: Row[] = []
  let last = 0
  const published = (item: FollowUpItem) =>
    items.find((known) => known.published && same(known, item))
  const rowOf = (id: ItemId) => {
    const row = rows.find((each) => each.id === id)
    if (!row) throw new Error(`No follow-up ${id}`)
    return row
  }

  return {
    rows,
    async open() {
      return rows
        .filter(({ status }) => status === 'open')
        .map(({ status: _status, item, ...row }) => {
          const shown = item && published(item)
          const seen = { title: shown?.title ?? null, path: shown?.path ?? null }
          return { ...row, item: item && { collection: item.collection, id: item.id, ...seen } }
        })
    },
    exists: async (id) => rows.some((row) => row.id === id),
    isPublished: async (item) => published(item) !== undefined,
    async add(followUp: NewFollowUp | TimelineFollowUp) {
      const id: ItemId = String((last += 1))
      const own = { milestone: null, lastDay: null, ...followUp }
      rows.push({ ...own, id, status: 'open', lastLookedAt: null })
      return id
    },
    async look(id, changes, at) {
      Object.assign(rowOf(id), changes, { lastLookedAt: at })
    },
    ofTimelines: async () =>
      rows.flatMap(({ id, milestone, lookAt, lastDay }) =>
        milestone ? [{ id, milestone, lookAt, lastDay }] : [],
      ),
    async correct(id, { lookAt, lastDay }) {
      Object.assign(rowOf(id), { lookAt, lastDay })
    },
    ofItem: async (item) => rows.filter((row) => same(row.item, item)).map(({ id }) => id),
    async remove(ids) {
      const kept = rows.filter(({ id }) => !ids.includes(id))
      rows.splice(0, rows.length, ...kept)
    },
  }
}
