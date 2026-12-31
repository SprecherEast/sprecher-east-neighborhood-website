import type { TaskConfig, Where } from 'payload'

type ScheduleConfig = NonNullable<TaskConfig['schedule']>[number]
type BeforeSchedule = NonNullable<NonNullable<ScheduleConfig['hooks']>['beforeSchedule']>

/** A scheduled run takes seconds at most: a job still "processing" after this was cut off. */
export const STUCK_AFTER_MS = 60 * 60 * 1000

/**
 * The check before scheduling a task in `queue`: puts back a job of it left "processing", for
 * example by a restart in the middle of a run. Payload 3.91 has no timeout for that, and its default
 * check counts such a job as running, so the task would never be scheduled again and its work would
 * stop without a sign (#274). Each task that uses it is safe to run again: it decides from what is
 * due when it runs. Logs a warning, its `label` first, then lets Payload's default check decide.
 * Used by the retention queue (#274) and the AI agent publisher's (#1976).
 */
export function releaseStuckJobsIn(queue: string, label: string): BeforeSchedule {
  const releaseStuckJobs: BeforeSchedule = async (args) => {
    const { queueable, req } = args
    const where: Where = {
      and: [
        { queue: { equals: queue } },
        { taskSlug: { equals: queueable.taskConfig?.slug } },
        { processing: { equals: true } },
        { completedAt: { exists: false } },
        { updatedAt: { less_than: new Date(Date.now() - STUCK_AFTER_MS).toISOString() } },
      ],
    }
    const { totalDocs } = await req.payload.db.count({ collection: 'payload-jobs', where, req })
    if (totalDocs > 0) {
      await req.payload.db.updateMany({
        collection: 'payload-jobs',
        where,
        data: { processing: false },
        req,
      })
      req.payload.logger.warn(
        `${label}: ${totalDocs} ${queueable.taskConfig?.slug} job(s) were stuck in processing; queued again`,
      )
    }
    return args.defaultBeforeSchedule(args)
  }
  return releaseStuckJobs
}
