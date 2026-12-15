import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { RunUpkeep } from '../domain/ports'
import { createRunRetentionTask, RUN_RETENTION_TASK } from './runRetention'

/*
 * The run log's hourly task (#1698, #1931): it reads the time, deletes through the upkeep and then
 * checks every mark, and logs counts only; a failure stops the pass, fails the job and checks no
 * mark, and the error names no data. The cleanup's own guards are its use case's
 * (`application/runs/deleteExpiredRuns.test.ts`), and the whole task against real Payload, a
 * published read that can't be trusted included: `runRetention.payload.test.ts`.
 */

const NOW = Date.parse('2026-12-14T00:00:00.000Z')

/** The task's handler run on a request whose upkeep is these flows. */
async function runTask(upkeep: Pick<RunUpkeep, 'deleteExpiredRuns' | 'refreshEveryKeeper'>) {
  const logger = { info: vi.fn(), warn: vi.fn() }
  const req = { payload: { logger } } as unknown as PayloadRequest
  const reach = vi.fn(() => upkeep)
  const task = createRunRetentionTask(reach)
  const handler = task.handler as unknown as (args: { req: PayloadRequest }) => Promise<unknown>
  return { run: () => handler({ req }), reach, req, logger, task }
}

describe('the run retention task', () => {
  it('runs hourly under its slug, deletes at the current time, then checks every mark', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    try {
      const calls: string[] = []
      const upkeep = {
        deleteExpiredRuns: vi.fn(async () => (calls.push('delete'), 2)),
        refreshEveryKeeper: vi.fn(async () => (calls.push('remark'), 1)),
      }
      const { run, reach, req, logger, task } = await runTask(upkeep)
      expect(task.slug).toBe(RUN_RETENTION_TASK)

      expect(await run()).toEqual({ output: { deleted: 2, remarked: 1 } })
      expect(reach).toHaveBeenCalledExactlyOnceWith(req)
      expect(upkeep.deleteExpiredRuns).toHaveBeenCalledExactlyOnceWith(NOW)
      expect(calls).toEqual(['delete', 'remark'])
      expect(logger.info).toHaveBeenCalledWith(
        'Retention: deleted 2 AI agent runs; 1 keeper marks corrected',
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('fails the job when the cleanup fails, naming no data, and checks no mark', async () => {
    const upkeep = {
      deleteExpiredRuns: vi.fn(async () => {
        throw new Error('The published posts read answered an id that is no stored id.')
      }),
      refreshEveryKeeper: vi.fn(async () => 0),
    }
    const { run, logger } = await runTask(upkeep)
    await expect(run()).rejects.toThrow(`Retention task ${RUN_RETENTION_TASK} failed (Error)`)
    expect(upkeep.refreshEveryKeeper).not.toHaveBeenCalled()
    expect(logger.info).not.toHaveBeenCalled()
  })
})
