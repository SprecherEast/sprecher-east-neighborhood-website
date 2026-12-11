import { NotFound, type PayloadRequest } from 'payload'

import type { AgentRun } from '@/payload-types'

import { AGENT_RUNS } from '../agentRuns'

/**
 * The calling agent's own run with this `runId`, or "not found". It filters on the run's owner
 * itself, so a client that may read every agent's runs (`runs`) still attaches its suggestions
 * and reports only to its own (#1698).
 */
export async function findOwnRun(req: PayloadRequest, runId: string): Promise<AgentRun> {
  if (typeof req.user?.id !== 'number') throw new NotFound(req.t)
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    where: { and: [{ runId: { equals: runId } }, { agent: { equals: req.user.id } }] },
    limit: 1,
    depth: 0,
    overrideAccess: false,
    user: req.user,
  })
  if (!docs[0]) throw new NotFound(req.t)
  return docs[0]
}

/** A stored group field (an item's `meta`, say) as an object to spread; anything else is empty. */
export const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

/** A tool's answer: one line of JSON the agent can read. */
export const toToolAnswer = (result: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(result) }],
})
