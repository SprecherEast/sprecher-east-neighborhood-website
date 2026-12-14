import type { PayloadRequest } from 'payload'

import { relationId } from '@/platform/lib'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { RunLog } from '../../domain/ports'
import { AGENT_REVIEW_ITEMS as REPORTS, AGENT_RUNS as RUNS } from '../../domain/runs'
import type { StoredRun } from '../../domain/runRetention'

/*
 * The run log on Payload (decision 0026 §3.2, #1930), for one request: each query with the access
 * it had. Finding the caller's own run and adding a report run as the calling agent (`user`, with
 * access applied), so the collections' own access is a second lock behind the use cases; reading a
 * named run's owner and checking a run's owner for the report hook read past access, and use only
 * the owner. The upkeep's reads and writes (#1698, #1931: the keeper marks and the 90-day cleanup)
 * run as the server for no agent, so they bypass access on purpose, and read only ids, run ids,
 * storing times, marks and what reports point at, never shown to an agent; each passes `req`, so it
 * runs inside the save or task that asked. An id that names no stored item reads nothing and is
 * never deleted. No `server-only` guard: `cms.ts` loads it through `data/adapter.ts` for
 * `payload.config.ts`, which the Payload command line loads outside Next.js.
 */

/** The migration that started recording what runs lead to (#1698). */
export const RUN_LINKS_MIGRATION = '20261205_034752_run_reports'

/** What the upkeep reads of a run: as the retention rule reads it. */
const STORED_RUN = { runId: true, createdAt: true, isKeeper: true } as const

/** A run record as the rule reads it. */
const toStoredRun = (doc: {
  id: number
  runId: string
  createdAt: string
  isKeeper?: boolean | null
}): StoredRun => ({
  id: toItemId(doc.id),
  runId: doc.runId,
  storedAt: doc.createdAt,
  isKeeper: doc.isKeeper === true,
})

/** The stored ids these ids name; one that names none is left out, so it reaches no query. */
const storedIds = (ids: readonly string[]): number[] =>
  ids.flatMap((id) => {
    const stored = toStoredId(id)
    return stored === null ? [] : [stored]
  })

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

  async runsNamed({ runIds = [], ids = [] }) {
    if (runIds.length === 0 && ids.length === 0) return []
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: { or: [{ runId: { in: [...runIds] } }, { id: { in: storedIds(ids) } }] },
      select: STORED_RUN,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.map(toStoredRun)
  },

  async everyRun() {
    const { docs } = await req.payload.find({
      collection: RUNS,
      select: STORED_RUN,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.map(toStoredRun)
  },

  async runsStoredBefore(cutoff) {
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: { createdAt: { less_than: cutoff } },
      select: STORED_RUN,
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.map(toStoredRun)
  },

  async marksOf(ids) {
    const asked = storedIds(ids)
    if (asked.length === 0) return new Map()
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: { id: { in: asked } },
      select: { isKeeper: true, keptFor: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return new Map(
      docs.map((doc) => [
        toItemId(doc.id),
        { isKeeper: doc.isKeeper === true, keptFor: doc.keptFor ?? null },
      ]),
    )
  },

  async setMark(id, mark) {
    // An id it never gave, or a run no longer stored, names nothing: no mark is written
    const asked = storedIds([id])
    if (asked.length === 0) return
    // The mark's fields refuse every API write (`markedByServer`): only the server sets them
    const { errors } = await req.payload.update({
      collection: RUNS,
      where: { id: { in: asked } },
      data: mark,
      depth: 0,
      overrideAccess: true,
      req,
    })
    if (errors.length > 0) throw new Error(`Keeper mark not stored: ${errors[0].message}`)
  },

  async reportTargets(runs) {
    const runIdOf = new Map(runs.flatMap((run) => storedIds([run.id]).map((id) => [id, run.runId])))
    if (runIdOf.size === 0) return []
    const { docs } = await req.payload.find({
      collection: REPORTS,
      where: { and: [{ run: { in: [...runIdOf.keys()] } }, { targetId: { exists: true } }] },
      select: { run: true, targetCollection: true, targetId: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.flatMap((doc) => {
      const runId = runIdOf.get(relationId(doc.run) ?? -1)
      const kind = doc.targetCollection
      return runId && kind && doc.targetId ? [{ runId, kind, item: toItemId(doc.targetId) }] : []
    })
  },

  async runsReportingOn(kind, item) {
    const target = toStoredId(item)
    if (target === null) return []
    const { docs } = await req.payload.find({
      collection: REPORTS,
      where: {
        and: [{ targetCollection: { equals: kind } }, { targetId: { equals: target } }],
      },
      select: { run: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.flatMap((doc) => {
      const run = relationId(doc.run)
      return run === null ? [] : [toItemId(run)]
    })
  },

  async stillDeletable(ids, cutoff, since) {
    const asked = storedIds(ids)
    if (asked.length === 0) return []
    const { docs } = await req.payload.find({
      collection: RUNS,
      where: {
        and: [
          { id: { in: asked } },
          { createdAt: { less_than: cutoff } },
          { createdAt: { greater_than_equal: since } },
          { isKeeper: { not_equals: true } },
        ],
      },
      select: {},
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs.map((doc) => toItemId(doc.id))
  },

  async deleteWithReports(ids) {
    const gone = storedIds(ids)
    if (gone.length === 0) return 0
    // Exactly these runs, and their reports first: a report can't outlive its run
    await req.payload.delete({
      collection: REPORTS,
      where: { run: { in: gone } },
      overrideAccess: true,
      req,
    })
    const { docs } = await req.payload.delete({
      collection: RUNS,
      where: { id: { in: gone } },
      overrideAccess: true,
      req,
    })
    return docs.length
  },

  /**
   * When the run reports migration ran here, as Payload recorded it, not when its file was written.
   * Null when that can't be read, logged, and then nothing is deleted.
   */
  async linksRecordedSince() {
    try {
      const { docs } = await req.payload.find({
        collection: 'payload-migrations',
        where: { name: { equals: RUN_LINKS_MIGRATION } },
        sort: 'createdAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
      return docs[0]?.createdAt ?? null
    } catch (error) {
      req.payload.logger.warn({ err: error }, 'Run log retention: migration record not read')
      return null
    }
  },
})

/** The stored id an id names; one that can name none is refused, never written. */
function storedId(id: string): number {
  const stored = toStoredId(id)
  if (stored === null) throw new Error('The run log was given an id that names no stored item.')
  return stored
}
