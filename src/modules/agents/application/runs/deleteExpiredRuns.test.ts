import { describe, expect, it, vi } from 'vitest'

import type { PublishedReads } from '../../domain/ports'
import { runCutoff } from '../../domain/runRetention'
import { upkeepWorld } from '../../testing/runUpkeepHarness'
import { deleteExpiredRuns } from './deleteExpiredRuns'

/*
 * The run log's 90-day cleanup (#1698, #1931), with every guard in its order: nothing goes when the
 * start of link-recording can't be read; the rule chooses, then is applied again just before
 * deleting, so an item published in between keeps its run; and the last read of age and mark picks
 * exactly the runs deleted, with their reports. On the in-memory run log and the kernel's in-memory
 * suggestions; against real Payload: `cms/runRetention.payload.test.ts`.
 */

const NOW = Date.parse('2027-12-01T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000
const SINCE = '2026-12-10T00:00:00.000Z'
const aged = (days: number) => new Date(NOW - days * DAY).toISOString()
const KEEPER = { isKeeper: true, keptFor: 'posts 9: Gone' }

/** Old runs that led to nothing (1), to a draft (2), to a live item (3), a keeper (4), a young run (5) and one stored before links (6). */
async function world(linksSince: string | null = SINCE) {
  const w = upkeepWorld(
    [
      { id: '1', runId: 'old-plain', agent: '10', storedAt: aged(91) },
      { id: '2', runId: 'old-draft', agent: '10', storedAt: aged(120) },
      { id: '3', runId: 'old-live', agent: '10', storedAt: aged(200) },
      { id: '4', runId: 'old-keeper', agent: '10', storedAt: aged(300), mark: KEEPER },
      { id: '5', runId: 'young', agent: '10', storedAt: aged(30) },
      { id: '6', runId: 'before-links', agent: '10', storedAt: '2026-12-07T00:00:00.000Z' },
    ],
    { linksSince },
  )
  const draft = await w.file('posts', 'Held', { agentRunId: 'old-draft', publish: false })
  w.report('2', 'posts', draft)
  await w.file('events', 'Skating', { agentRunId: 'old-live', publish: true })
  return w
}

const left = (w: Awaited<ReturnType<typeof world>>) => w.runLog.runs.map((run) => run.runId)

describe('deleteExpiredRuns', () => {
  it('deletes the old runs nothing published is behind, with their reports, and keeps the rest', async () => {
    const w = await world()
    expect(await deleteExpiredRuns(w.runLog, w.published, NOW)).toBe(2)
    expect(left(w)).toEqual(['old-live', 'old-keeper', 'young', 'before-links'])
    expect(w.runLog.reports).toEqual([])
  })

  it('deletes nothing, and reads no run, when the start of link-recording can’t be read', async () => {
    const w = await world(null)
    const runsStoredBefore = vi.spyOn(w.runLog, 'runsStoredBefore')
    expect(await deleteExpiredRuns(w.runLog, w.published, NOW)).toBe(0)
    expect(runsStoredBefore).not.toHaveBeenCalled()
    expect(left(w)).toHaveLength(6)
  })

  it('keeps a run whose item was published between the two checks', async () => {
    const w = await world()
    const later = await w.file('posts', 'Published later', {
      agentRunId: 'old-plain',
      publish: false,
    })
    let reads = 0
    const published: PublishedReads = {
      events: w.published.events,
      posts: {
        among: (ids) => w.published.posts.among(ids),
        fromRuns: async (runIds) => {
          const answer = await w.published.posts.fromRuns(runIds)
          if (++reads === 1) await w.posts.desk.publish(later, { decision: 'Now.', approve: true })
          return answer
        },
      },
    }
    expect(await deleteExpiredRuns(w.runLog, published, NOW)).toBe(1)
    expect(left(w)).toContain('old-plain')
    expect(left(w)).not.toContain('old-draft')
  })

  it('deletes only what the last read of age and mark lets go, and asks it with the cutoff and start', async () => {
    const w = await world()
    const stillDeletable = vi.spyOn(w.runLog, 'stillDeletable').mockImplementation(async () => {
      // A mark set since the rule chose the runs keeps both
      return []
    })
    const deleteWithReports = vi.spyOn(w.runLog, 'deleteWithReports')
    expect(await deleteExpiredRuns(w.runLog, w.published, NOW)).toBe(0)
    expect(stillDeletable).toHaveBeenCalledExactlyOnceWith(['1', '2'], runCutoff(NOW), SINCE)
    expect(deleteWithReports).not.toHaveBeenCalled()
    expect(left(w)).toHaveLength(6)
  })

  it('deletes exactly the runs the last read names', async () => {
    const w = await world()
    vi.spyOn(w.runLog, 'stillDeletable').mockResolvedValue(['2'])
    expect(await deleteExpiredRuns(w.runLog, w.published, NOW)).toBe(1)
    expect(left(w)).toContain('old-plain')
    expect(left(w)).not.toContain('old-draft')
  })

  it('deletes nothing when a published read fails', async () => {
    const w = await world()
    const failing: PublishedReads = {
      ...w.published,
      events: { ...w.published.events, fromRuns: async () => Promise.reject(new Error('down')) },
    }
    await expect(deleteExpiredRuns(w.runLog, failing, NOW)).rejects.toThrow('down')
    expect(left(w)).toHaveLength(6)
  })

  it.each(['reportTargets', 'stillDeletable'] as const)(
    'deletes nothing when the run log’s %s read fails',
    async (read) => {
      const w = await world()
      vi.spyOn(w.runLog, read).mockRejectedValue(new Error('down'))
      const deleteWithReports = vi.spyOn(w.runLog, 'deleteWithReports')
      await expect(deleteExpiredRuns(w.runLog, w.published, NOW)).rejects.toThrow('down')
      expect(deleteWithReports).not.toHaveBeenCalled()
      expect(left(w)).toHaveLength(6)
    },
  )

  it('reads what runs led to only when an old run could go', async () => {
    const w = await world()
    const reportTargets = vi.spyOn(w.runLog, 'reportTargets')
    expect(await deleteExpiredRuns(w.runLog, w.published, Date.parse(SINCE))).toBe(0)
    expect(reportTargets).not.toHaveBeenCalled()
  })
})
