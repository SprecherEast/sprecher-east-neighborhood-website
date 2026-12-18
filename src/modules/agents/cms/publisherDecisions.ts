import type { Field, FieldHook } from 'payload'

import { hasAgent } from '@/platform/payload/roles'
import { toItemId } from '@/platform/payload/storedId'

import type { PublisherReportFor } from './flows'
import { answerId } from './tools/runs'

/**
 * What the site's publisher decided of the items a run filed (#1977, decision 0031), as the run's
 * read gives it to an agent: each one published (with its live address and why it passed), held,
 * or taken back after its live check, in fixed words only. The scout reads it with the run tools
 * it already has, on its own earlier runs, for its report; nothing is stored, and no review's
 * judgment is shown. Worked out on an agent's read alone (staff have the run's reviews), and empty
 * (`null`) when that read fails, so a run always reads.
 */
const decisionsOfRun =
  (reportFor: PublisherReportFor): FieldHook =>
  async ({ data, req }) => {
    const run = data?.id === undefined || data?.id === null ? null : toItemId(data.id)
    if (!hasAgent(req.user) || run === null) return null
    try {
      const decisions = await reportFor(req).decisionsOfRun(run)
      return decisions.map(({ id, ...entry }) => ({ ...entry, id: answerId(id) }))
    } catch (error) {
      req.payload.logger.warn({ err: error, run }, 'Could not read the publisher’s decisions')
      return null
    }
  }

/** The run's virtual `publisherDecisions` field, bound to the publisher's report flows. */
export const publisherDecisionsField = (reportFor: PublisherReportFor): Field => ({
  name: 'publisherDecisions',
  type: 'json',
  virtual: true,
  access: { create: () => false, update: () => false },
  admin: { hidden: true },
  hooks: { afterRead: [decisionsOfRun(reportFor)] },
})
