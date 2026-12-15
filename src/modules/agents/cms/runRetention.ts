import type { TaskConfig } from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import type { UpkeepReach } from './flows'

/*
 * The run log's hourly retention task (#1698): it deletes what the owner's rule lets go and then
 * checks every remaining run's keeper mark, both use cases in `application/runs/` (#1931) reached
 * through the upkeep flows `cms.ts` binds. The task runs as nobody, for no agent; it reads the time
 * here, at the edge, and logs counts only.
 */

/** The task's slug in Payload's jobs queue. */
export const RUN_RETENTION_TASK = 'deleteExpiredAgentRuns'

/**
 * The hourly retention task for the run log: deletes what the rule lets go, then checks every
 * remaining run's keeper mark against the same rule, so a mark a failed save left behind is put
 * right within the hour. A failure stops the pass and fails the job, which Payload logs.
 */
export const createRunRetentionTask = (
  reach: UpkeepReach<'deleteExpiredRuns' | 'refreshEveryKeeper'>,
): TaskConfig<{
  input: object
  output: { deleted: number; remarked: number }
}> => ({
  slug: RUN_RETENTION_TASK,
  label: 'Delete AI agent runs older than 90 days',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const { deleted, remarked } = await withoutPersonalData(RUN_RETENTION_TASK, async () => {
      const upkeep = reach(req)
      return {
        deleted: await upkeep.deleteExpiredRuns(Date.now()),
        remarked: await upkeep.refreshEveryKeeper(),
      }
    })
    req.payload.logger.info(
      `Retention: deleted ${deleted} AI agent runs; ${remarked} keeper marks corrected`,
    )
    return { output: { deleted, remarked } }
  },
})
