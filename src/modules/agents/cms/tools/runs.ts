import { NotFound, type PayloadRequest } from 'payload'

import type { ItemId } from '@/platform/lib'
import { toStoredId } from '@/platform/payload/storedId'

import type { OwnRun } from '../../domain/ports'
import { callerOfRequest } from '../scopes'
import { runChecksOf } from '../flows'

/**
 * The calling agent's own run with this `runId`, or "not found" (`requireOwnRun`, #1930). It finds
 * the run by its owner, so a client that may read every agent's runs (`runs`) still attaches its
 * suggestions and reports only to its own (#1698). For `submitSuggestion`, until it takes its flows
 * as an argument (#1933); a request that did not pass the MCP check finds nothing.
 */
export async function findOwnRun(req: PayloadRequest, runId: string): Promise<OwnRun> {
  const checks = runChecksOf(req)
  const run = checks ? await checks.requireOwnRun(callerOfRequest(req), runId) : 'not-found'
  if (run === 'not-found') throw new NotFound(req.t)
  return run
}

/** A tool's answer: one line of JSON the agent can read. */
export const toToolAnswer = (result: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(result) }],
})

/** A stored item's id as a tool's answer gives it: a number. */
export function answerId(id: ItemId): number {
  const stored = toStoredId(id)
  if (stored === null) throw new Error('The store answered an id it never gives.')
  return stored
}
