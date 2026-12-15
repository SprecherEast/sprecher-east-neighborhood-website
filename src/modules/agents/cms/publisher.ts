import type { TaskConfig } from 'payload'

import { AGENT_PUBLISHER_QUEUE } from '@/platform/payload/jobRunners'
import { releaseStuckJobsIn } from '@/platform/payload/stuckJobs'

import type { LiveCheckPass, PublisherPass } from '../domain/publisherPorts'
import type { PublisherFlowsFor } from './flows'

/*
 * The site's publisher as a Payload job (#1976, decision 0030): every 15 minutes, on its own queue
 * and runner (`jobRunners.ts`), it runs one pass of the use case `cms.ts` binds
 * (`application/publisher/`), then one pass of the live check of what it published (#1977,
 * decision 0031). The task runs as nobody, for no agent; it logs counts and review ids only, never
 * an item's text.
 */

/** The task's slug in Payload's jobs queue. */
export const PUBLISHER_TASK = 'publishReviewedDrafts'

/** When a pass is scheduled: every 15 minutes. */
const PUBLISHER_SCHEDULE: NonNullable<TaskConfig['schedule']> = [
  {
    cron: '*/15 * * * *',
    queue: AGENT_PUBLISHER_QUEUE,
    hooks: { beforeSchedule: releaseStuckJobsIn(AGENT_PUBLISHER_QUEUE, 'Publisher') },
  },
]

/** One part of the log line: how many, and which reviews. */
const part = (what: string, ids: readonly string[]) =>
  `${what} ${ids.length}${ids.length > 0 ? ` (reviews ${ids.join(', ')})` : ''}`

/** The pass as one log line: counts and review ids, and why it looked at nothing, if it didn't. */
export function describePass(pass: PublisherPass): string {
  const stopped = pass.stopped === null ? '' : `; stopped: ${pass.stopped}`
  const parts = [
    part('published', pass.published),
    part('held', pass.held),
    part('waiting', pass.waiting),
    ...(pass.recovered.length > 0 ? [part('claims left by a stopped pass', pass.recovered)] : []),
    ...(pass.liveUnreviewed.length > 0
      ? [part('live, not confirmed as reviewed', pass.liveUnreviewed)]
      : []),
  ]
  return `Publisher: ${parts.join('; ')}${stopped}`
}

/** What of a live check's pass staff must look at, by its part of the log line (#1977). */
const FOR_STAFF = {
  unreachable: 'its page on the site not reached',
  notTakenBack: 'not taken back, the site would not save it',
  unchecked: 'not read by its last try',
} as const

/** Whether a live check's pass has anything staff must look at. */
const forStaff = (pass: LiveCheckPass) =>
  (Object.keys(FOR_STAFF) as (keyof typeof FOR_STAFF)[]).some((key) => pass[key].length > 0)

/** The live check's pass as one log line: counts and review ids of each outcome. */
export const describeLiveChecks = (pass: LiveCheckPass): string =>
  `Publisher live check: ${[
    part('landed', pass.lands),
    part('taken back', pass.takenBack),
    part('waiting', pass.waiting),
    part('skipped', pass.skipped),
    ...Object.entries(FOR_STAFF).flatMap(([key, what]) => {
      const ids = pass[key as keyof typeof FOR_STAFF]
      return ids.length > 0 ? [part(what, ids)] : []
    }),
  ].join('; ')}`

/**
 * The publisher's task: one pass, then one pass of live checks, each logged in counts and ids; an
 * item taken back is logged as a warning, for staff. A failure before any review is read (the
 * settings or the review log) fails the job, which Payload logs; each review's own failure leaves
 * it for a later pass.
 */
export const createPublisherTask = (
  reach: PublisherFlowsFor,
): TaskConfig<{
  input: object
  output: { published: number; held: number; waiting: number; takenBack: number }
}> => ({
  slug: PUBLISHER_TASK,
  label: 'Publish AI agent drafts a separate reviewer judged routine',
  schedule: PUBLISHER_SCHEDULE,
  handler: async ({ req }) => {
    const flows = reach(req)
    const pass = await flows.publishReviewedDrafts()
    // An item live with a version not confirmed as reviewed is for staff at once; a claim left
    // behind means a pass stopped half way: staff should know
    if (pass.liveUnreviewed.length > 0) req.payload.logger.error(describePass(pass))
    else if (pass.recovered.length > 0) req.payload.logger.warn(describePass(pass))
    else req.payload.logger.info(describePass(pass))
    const live = await flows.checkPublishedLive()
    // A site not reached, a take-back not saved or an item not read, by the last try: for staff
    if (forStaff(live)) req.payload.logger.error(describeLiveChecks(live))
    else if (live.takenBack.length > 0) req.payload.logger.warn(describeLiveChecks(live))
    else req.payload.logger.info(describeLiveChecks(live))
    return {
      output: {
        published: pass.published.length,
        held: pass.held.length,
        waiting: pass.waiting.length,
        takenBack: live.takenBack.length,
      },
    }
  },
})
