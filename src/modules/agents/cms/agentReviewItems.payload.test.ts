import { NotFound, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import type { AgentRun } from '@/payload-types'
import {
  type Account,
  bootPayload,
  createAccount,
} from '@/platform/payload/testing/inMemoryPayload'

import { REPORT } from '../testing/runLogContract'

/*
 * The review-item hook as the lock of its own (#1698, #1930): an item written straight to the
 * collection as an agent, past `reportItem` and its own-run check, lands only on that agent's own
 * run, with `agent` set by the server, and an item on another agent's run is refused as not found
 * and stores nothing. On Payload with in-memory SQLite.
 */

let payload: Payload
let scout: Account
let other: Account
let ownRun: number
let othersRun: number

const RUN = {
  agentName: 'Scout',
  pipelineVersion: 1,
  repoCommit: 'c'.repeat(40),
  status: 'succeeded' as const,
  startedAt: '2026-12-01T22:00:00.000Z',
}

const createRun = async (runId: string, user: Account) =>
  (
    await payload.create({
      collection: 'agent-runs',
      data: { ...RUN, runId },
      user,
      overrideAccess: false,
    })
  ).id

/** Writes a review item as `user`, with access applied, as an agent's own request would. */
const report = (user: Account, run: number | { id: number }, summary: string) =>
  payload.create({
    collection: 'agent-review-items',
    // `agent` names someone else, to show the server sets it
    // A relation may be sent as its document; the hook reads only its id
    data: { ...REPORT, targetId: null, run: run as number | AgentRun, summary, agent: other.id },
    user,
    overrideAccess: false,
    depth: 0,
  })

const stored = async (summary: string) =>
  (
    await payload.find({
      collection: 'agent-review-items',
      where: { summary: { equals: summary } },
      depth: 0,
      overrideAccess: true,
    })
  ).docs

beforeAll(async () => {
  ;({ payload } = await bootPayload())
  await createAccount(payload, 'admin', 'ana')
  scout = await createAccount(payload, 'agent', 'scout')
  other = await createAccount(payload, 'agent', 'other')
  ownRun = await createRun('scout-hook-own', scout)
  othersRun = await createRun('other-hook-own', other)
}, 60_000)

describe('a review item written straight to the collection by an agent', () => {
  it('is refused as not found on another agent’s run, and nothing is stored', async () => {
    await expect(report(scout, othersRun, 'On another’s run.')).rejects.toBeInstanceOf(NotFound)
    await expect(
      report(scout, { id: othersRun }, 'On another’s run, by id.'),
    ).rejects.toBeInstanceOf(NotFound)
    expect(await stored('On another’s run.')).toEqual([])
    expect(await stored('On another’s run, by id.')).toEqual([])
  })

  it.each([
    ['its id', () => ownRun],
    ['`{ id }`', () => ({ id: ownRun })],
  ])('lands on its own run named by %s, with the server setting its agent', async (named, run) => {
    const summary = `On its own run, named by ${named}.`
    await report(scout, run(), summary)
    const [item] = await stored(summary)
    expect(item?.run).toBe(ownRun)
    expect(item?.agent).toBe(scout.id)
  })
})
