import { createLocalReq, type Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import {
  type Account,
  bootPayload,
  createAccount,
  NO_REVALIDATE,
} from '@/platform/payload/testing/inMemoryPayload'

import { deleteExpiredRuns } from '../testing/publishedOnPayload'
import { recordRunLinksMigration } from '../testing/runLinksMigration'
import { publishedOf, type SuggestionStores } from './tools/suggestionStores'

/**
 * The run log's retention task (#1698) against real Payload on in-memory SQLite: it deletes runs
 * stored over 90 days ago, with their review items, and keeps every run behind an item that is
 * published when it runs, a suggestion it made or an item one of its reports pointed at, including
 * one published after the run. It fails closed: no record of when links began, a mark set since
 * the rule chose, or a published read that can't be trusted deletes nothing. The rule itself:
 * `domain/runRetention.test.ts`; the use case's guards on the fakes:
 * `application/runs/deleteExpiredRuns.test.ts`.
 */

let payload: Payload
let scout: Account

const RUN = {
  pipelineVersion: 1,
  repoCommit: 'a'.repeat(40),
  startedAt: '2026-08-01T22:00:00.000Z',
  status: 'succeeded' as const,
}
const SOURCE_URL = 'https://www.cityofmadison.com/e/7'
const DAY = 24 * 60 * 60 * 1000
// Long after the run log started recording links
const NOW = Date.parse('2027-12-01T12:00:00.000Z')
// When the run reports migration ran on this database: days after its file was written
const MIGRATED_AT = '2026-12-10T00:00:00.000Z'
let migrationRow = 0

beforeAll(async () => {
  payload = (await bootPayload()).payload
  scout = await createAccount(payload, 'agent', 'scout')
  migrationRow = await recordRunLinksMigration(payload, MIGRATED_AT)
}, 60_000)

describe('the retention task', () => {
  const run = async (runId: string, ageDays: number) => {
    const created = await payload.create({
      collection: 'agent-runs',
      data: { ...RUN, runId, agentName: runId },
      user: scout,
      overrideAccess: false,
    })
    await payload.db.updateOne({
      collection: 'agent-runs',
      id: created.id,
      data: { createdAt: new Date(NOW - ageDays * DAY).toISOString() },
    })
    return created.id
  }
  const event = (title: string, published: boolean, agentRunId: string | null = null) =>
    payload.create({
      collection: 'events',
      data: {
        title,
        slug: title.toLowerCase().replaceAll(' ', '-'),
        date: '2026-08-01',
        agentRunId,
        _status: published ? 'published' : 'draft',
      },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
  const report = (runDocId: number, targetId: number) =>
    payload.create({
      collection: 'agent-review-items',
      data: {
        run: runDocId,
        kind: 'update',
        targetCollection: 'events',
        targetId,
        summary: 'The time changed.',
        sourceUrl: SOURCE_URL,
      },
      overrideAccess: true,
    })
  const exists = async (id: number) =>
    (await payload.count({ collection: 'agent-runs', where: { id: { equals: id } } })).totalDocs ===
    1

  it('deletes old runs that led to nothing published, and keeps the rest', async () => {
    const plain = await run('old-plain', 91)
    const draftOnly = await run('old-draft', 120)
    await event('Draft from old run', false, 'old-draft')
    const behindPublished = await run('old-published', 200)
    await event('Published from old run', true, 'old-published')
    const reportedLive = await run('old-reported', 100)
    const live = await event('Live event', true)
    await report(reportedLive, live.id)
    const reportedDraft = await run('old-reported-draft', 100)
    const draft = await event('Draft event', false)
    const goneItem = await report(reportedDraft, draft.id)
    const young = await run('young', 30)

    const req = await createLocalReq({}, payload)
    expect(await deleteExpiredRuns(req, NOW)).toBe(3)

    expect(await exists(plain)).toBe(false)
    expect(await exists(draftOnly)).toBe(false)
    expect(await exists(reportedDraft)).toBe(false)
    expect(await exists(behindPublished)).toBe(true)
    expect(await exists(reportedLive)).toBe(true)
    expect(await exists(young)).toBe(true)
    // A deleted run's review items go with it
    const left = await payload.count({
      collection: 'agent-review-items',
      where: { id: { equals: goneItem.id } },
    })
    expect(left.totalDocs).toBe(0)
  })

  it('keeps a run whose item was published after the run', async () => {
    const later = await run('old-later', 150)
    const item = await event('Published later', false, 'old-later')
    await payload.update({
      collection: 'events',
      id: item.id,
      data: { _status: 'published' },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    const req = await createLocalReq({}, payload)
    await deleteExpiredRuns(req, NOW)
    expect(await exists(later)).toBe(true)
  })

  it('keeps a run whose item was published once, then unpublished or deleted', async () => {
    const unpublished = await run('old-unpublished', 150)
    const first = await event('Published then unpublished', true, 'old-unpublished')
    await payload.update({
      collection: 'events',
      id: first.id,
      data: { _status: 'draft' },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    const deleted = await run('old-deleted', 150)
    const second = await event('Published then deleted', true, 'old-deleted')
    await payload.delete({
      collection: 'events',
      id: second.id,
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    const never = await run('old-never', 150)
    await event('Never published', false, 'old-never')

    const req = await createLocalReq({}, payload)
    await deleteExpiredRuns(req, NOW)
    expect(await exists(unpublished)).toBe(true)
    expect(await exists(deleted)).toBe(true)
    expect(await exists(never)).toBe(false)
  })

  it('never deletes a run stored before the migration ran, even after its file was written', async () => {
    const created = await payload.create({
      collection: 'agent-runs',
      data: { ...RUN, runId: 'before-links', agentName: 'before-links' },
      user: scout,
      overrideAccess: false,
    })
    // After the migration file's own timestamp, before it ran here
    await payload.db.updateOne({
      collection: 'agent-runs',
      id: created.id,
      data: { createdAt: '2026-12-07T00:00:00.000Z' },
    })
    const req = await createLocalReq({}, payload)
    await deleteExpiredRuns(req, NOW)
    expect(await exists(created.id)).toBe(true)
    const stored = await payload.findByID({ collection: 'agent-runs', id: created.id })
    expect(stored.isKeeper).toBe(false)
  })

  it('deletes nothing when the migration’s record is missing', async () => {
    const expired = await run('old-no-record', 120)
    await payload.delete({
      collection: 'payload-migrations',
      id: migrationRow,
      overrideAccess: true,
    })
    try {
      const req = await createLocalReq({}, payload)
      expect(await deleteExpiredRuns(req, NOW)).toBe(0)
      expect(await exists(expired)).toBe(true)
    } finally {
      migrationRow = await recordRunLinksMigration(payload, MIGRATED_AT)
    }
    // With the record back, the same run goes
    expect(await deleteExpiredRuns(await createLocalReq({}, payload), NOW)).toBeGreaterThan(0)
    expect(await exists(expired)).toBe(false)
  })

  it('deletes nothing when a published read answers an id that is no stored id', async () => {
    // Through the production narrowing and its check (`publishedOf`), as `cms.ts` binds it
    const odd = publishedOf({
      events: () => ({ published: { fromRuns: async () => [], among: async () => [] } }),
      posts: () => ({
        published: {
          fromRuns: async (runIds: string[]) =>
            runIds.map((runId) => ({
              id: 'x7',
              title: 'Odd',
              agentRunId: runId,
              sourceRunId: null,
            })),
          among: async () => [],
        },
      }),
    } as unknown as SuggestionStores)
    const expired = await run('old-odd', 120)
    const req = await createLocalReq({}, payload)
    await expect(deleteExpiredRuns(req, NOW, odd)).rejects.toThrow(
      'The published posts read answered an id that is no stored id.',
    )
    expect(await exists(expired)).toBe(true)
    // Read as published, the same run goes
    expect(await deleteExpiredRuns(await createLocalReq({}, payload), NOW)).toBeGreaterThan(0)
    expect(await exists(expired)).toBe(false)
  })

  it('keeps a run marked a keeper after it was chosen, with its review items', async () => {
    // The last read before deleting sees a mark set since the rule chose the run
    const raced = await run('old-raced', 150)
    const item = await report(raced, (await event('Raced draft', false)).id)
    const originalFind = payload.find.bind(payload)
    const spy = vi.spyOn(payload, 'find').mockImplementation((async (args: never) => {
      const { collection, where } = args as { collection: string; where?: unknown }
      if (collection === 'agent-runs' && JSON.stringify(where ?? {}).includes('isKeeper')) {
        await payload.db.updateOne({
          collection: 'agent-runs',
          id: raced,
          data: { isKeeper: true },
        })
      }
      return originalFind(args)
    }) as never)
    const req = await createLocalReq({}, payload)
    await deleteExpiredRuns(req, NOW)
    spy.mockRestore()
    expect(await exists(raced)).toBe(true)
    const left = await payload.count({
      collection: 'agent-review-items',
      where: { id: { equals: item.id } },
    })
    expect(left.totalDocs).toBe(1)
  })
})
