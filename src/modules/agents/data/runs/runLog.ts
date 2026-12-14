import type { PayloadRequest } from 'payload'

import { relationId } from '@/platform/lib'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { RunLog } from '../../domain/ports'

/*
 * The run log on Payload (decision 0026 §3.2, #1930), for one request: today's four queries, each
 * with the access it had. Finding the caller's own run and adding a report run as the calling agent
 * (`user`, with access applied), so the collections' own access is a second lock behind the use
 * cases; reading a named run's owner and checking a run's owner for the report hook read past
 * access, and use only the owner. No `server-only` guard: `cms.ts` loads it through
 * `data/adapter.ts` for `payload.config.ts`, which the Payload command line loads outside Next.js.
 */

const RUNS = 'agent-runs'
const REPORTS = 'agent-review-items'

/** The run log as the agent signed in on `req` calls it. */
export const payloadRunLog = (req: PayloadRequest): RunLog => ({
  async findOwnRun(runId, owner) {
    const agent = toStoredId(owner)
    if (agent === null) return null
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: { and: [{ runId: { equals: runId } }, { agent: { equals: agent } }] },
      limit: 1,
      depth: 0,
      overrideAccess: false,
      user: req.user,
    })
    const run = docs[0]
    return run ? { id: toItemId(run.id), runId: run.runId } : null
  },

  async ownerOf(runId) {
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: { runId: { equals: runId } },
      select: { agent: true },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const run = docs[0]
    if (!run) return undefined
    const owner = relationId(run.agent)
    return owner === null ? null : toItemId(owner)
  },

  async ownsRunRecord(run, owner) {
    const id = toStoredId(run)
    const agent = toStoredId(owner)
    if (id === null || agent === null) return false
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: { and: [{ id: { equals: id } }, { agent: { equals: agent } }] },
      select: { agent: true },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    return docs.length > 0
  },

  async addReport(run, { targetId, ...report }) {
    const stored = await req.payload.create({
      collection: REPORTS,
      data: {
        ...report,
        ...(targetId === undefined ? {} : { targetId: targetId === null ? null : storedId(targetId) }),
        run: storedId(run),
      },
      depth: 0,
      overrideAccess: false,
      user: req.user,
    })
    return toItemId(stored.id)
  },
})

/** The stored id an id names; one that can name none is refused, never written. */
function storedId(id: string): number {
  const stored = toStoredId(id)
  if (stored === null) throw new Error('The run log was given an id that names no stored item.')
  return stored
}
