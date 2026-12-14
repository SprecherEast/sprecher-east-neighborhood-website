import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { AGENT_REVIEW_ITEMS, AGENT_RUNS } from './agentRuns'
import { createRunRetentionTask } from './runRetention'
import type { PublishedReach } from './tools/suggestionStores'

/*
 * The retention task fails closed on a published read it can't trust (#1874): when a read answers
 * an id that is no stored id, the pass deletes nothing and fails, and Payload logs the failure on
 * the job. The rule itself against real Payload: `runRetention.payload.test.ts`.
 */

const NOW = Date.parse('2026-12-14T00:00:00.000Z')

/** A Payload that recorded links since July and holds one run past the age, with no reports. */
function payloadWithAnOldRun() {
  const find = vi.fn(async ({ collection }: { collection: string }) => {
    if (collection === 'payload-migrations') {
      return { docs: [{ createdAt: '2026-07-01T00:00:00.000Z' }] }
    }
    if (collection === AGENT_RUNS) {
      return {
        docs: [{ id: 1, runId: 'run-a', createdAt: '2026-08-01T00:00:00.000Z', isKeeper: false }],
      }
    }
    if (collection === AGENT_REVIEW_ITEMS) return { docs: [] }
    throw new Error(`The run log queried ${collection}.`)
  })
  const remove = vi.fn(async () => ({ docs: [] }))
  const update = vi.fn()
  const logger = { info: vi.fn(), warn: vi.fn() }
  const req = { payload: { find, delete: remove, update, logger } } as unknown as PayloadRequest
  return { req, remove, update }
}

/** Published reads where the run's post comes back with an id that is no stored id. */
const unreadableId: PublishedReach = {
  events: () => ({ fromRuns: async () => [], among: async () => [] }),
  posts: () => ({
    fromRuns: async () => [{ id: 'x7', title: 'Odd', agentRunId: 'run-a', sourceRunId: null }],
    among: async () => [],
  }),
}

describe('the run retention task', () => {
  it('deletes nothing that pass when a published read answers an id that is no stored id', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    try {
      const { req, remove, update } = payloadWithAnOldRun()
      const task = createRunRetentionTask(unreadableId)
      const run = task.handler as unknown as (args: { req: PayloadRequest }) => Promise<unknown>

      await expect(run({ req })).rejects.toThrow(
        'Retention task deleteExpiredAgentRuns failed (Error)',
      )
      expect(remove).not.toHaveBeenCalled()
      expect(update).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
