import type { TaskConfig } from 'payload'

import { failureKind } from './failureKind'
import { releaseStuckJobsIn } from './stuckJobs'

/**
 * The jobs queue the retention tasks run in (#274), apart from scheduled publishing's (#141).
 * Its runner is in `jobRunners.ts`.
 */
export const RETENTION_QUEUE = 'retention'

/** How often the runner looks for due jobs in that queue: every 10 minutes. */
export const RETENTION_RUNNER_CRON = '*/10 * * * *'

/**
 * Before scheduling, puts back in the queue a retention job left "processing" (`releaseStuckJobsIn`).
 * Re-running is safe: each task deletes only what is due at the time.
 */
export const releaseStuckJobs = releaseStuckJobsIn(RETENTION_QUEUE, 'Retention')

/** When each retention task is scheduled: every hour, on the hour. */
export const RETENTION_SCHEDULE: NonNullable<TaskConfig['schedule']> = [
  { cron: '0 * * * *', queue: RETENTION_QUEUE, hooks: { beforeSchedule: releaseStuckJobs } },
]

/**
 * Runs a retention task's work, and replaces a failure with an error that says only which task
 * failed, the error's name and its code. Payload logs a task's error and stores it on the job,
 * and a failed query's message lists its parameters: the email addresses the task looked up.
 */
export async function withoutPersonalData<T>(task: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    throw new Error(`Retention task ${task} failed (${failureKind(error)})`)
  }
}
