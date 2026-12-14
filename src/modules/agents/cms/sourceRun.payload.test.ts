import { createLocalReq } from 'payload'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  type Account,
  createAccount,
  NO_REVALIDATE,
} from '@/platform/payload/testing/inMemoryPayload'

import { NOT_PUBLISHABLE } from '../domain/publishOnRequest'
import { HOLD } from '../domain/publishRule'
import { registerClient, signIn } from '../testing/oauthFlow'
import {
  bootPublishOnRequest,
  type PublishOnRequestHarness,
} from '../testing/publishOnRequestHarness'
import { RUN_ID } from '../testing/publishRuleHarness'
import { recordRunLinksMigration } from '../testing/runLinksMigration'
import { deleteExpiredRuns } from '../testing/publishedOnPayload'

// A published item refreshes the site's pages, which needs Next.js; here it does nothing
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * Naming the run an item was reviewed from (#1698, the owner's decision of 2026-12-04), over real
 * MCP requests on in-memory SQLite: a caller publishing an item may name a run; the server records
 * it only when the run exists and is the caller's own or the caller holds `runs`, and refuses it
 * otherwise with the answer a held item gets. A recorded run becomes a keeper, stays one when the
 * item is unpublished or deleted, and is never deleted by the retention task.
 */

let h: PublishOnRequestHarness
let scout: Account
let reader: string
const SCOUT_RUN = 'scout-2026-08-01'
const DAY = 24 * 60 * 60 * 1000
// Long after the run log started recording links, so only its keeper mark keeps the run
const NOW = Date.parse('2027-12-01T12:00:00.000Z')

beforeAll(async () => {
  h = await bootPublishOnRequest()
  scout = await createAccount(h.payload, 'agent', 'scout')
  await recordRunLinksMigration(h.payload, '2026-12-05T04:00:00.000Z')
  const run = await h.payload.create({
    collection: 'agent-runs',
    data: {
      runId: SCOUT_RUN,
      agentName: 'Scout',
      pipelineVersion: 1,
      repoCommit: 'b'.repeat(40),
      status: 'succeeded',
      startedAt: '2026-08-01T22:00:00.000Z',
      report: '# Run header',
    },
    user: scout,
    overrideAccess: false,
  })
  // Stored long ago, so only its keeper mark can keep it
  await h.payload.db.updateOne({
    collection: 'agent-runs',
    id: run.id,
    data: { createdAt: new Date(NOW - 200 * DAY).toISOString() },
  })
  const clientId = await registerClient(h.payload, h.admin, h.agent, {
    name: 'Claude reader',
    scopes: ['read', 'suggest', 'publish', 'runs'],
  })
  reader = (await signIn(h.payload, h.admin, clientId, 'read suggest publish runs')).body
    .access_token
}, 60_000)

beforeEach(async () => {
  await h.setSwitch(false)
})

const scoutRun = async () => {
  const { docs } = await h.payload.find({
    collection: 'agent-runs',
    where: { runId: { equals: SCOUT_RUN } },
    overrideAccess: true,
  })
  return docs[0]
}

describe('publishItem with the run it was reviewed from', () => {
  it('refuses another agent’s run to a caller without the runs scope; the item stays held', async () => {
    const item = await h.heldDraft()
    const answer = await h.call('publishItem', { ...item, sourceRunId: SCOUT_RUN })
    expect(answer.text).toContain(NOT_PUBLISHABLE)
    expect(await h.isPublished('posts', item.id)).toBe(false)
    expect((await h.stored('posts', item.id)).sourceRunId ?? null).toBeNull()
  })

  it('refuses a run that was never stored, with the same answer', async () => {
    const item = await h.heldDraft()
    const answer = await h.call('publishItem', { ...item, sourceRunId: 'no-such-run' }, reader)
    expect(answer.text).toContain(NOT_PUBLISHABLE)
    expect(await h.isPublished('posts', item.id)).toBe(false)
  })

  it('records the caller’s own run without the runs scope', async () => {
    const item = await h.heldDraft()
    const answer = await h.answerOf('publishItem', { ...item, sourceRunId: RUN_ID })
    expect(answer).toMatchObject({ status: 'published' })
    expect((await h.stored('posts', item.id)).sourceRunId).toBe(RUN_ID)
  })

  it('records another agent’s run with the runs scope, and marks it a keeper that stays', async () => {
    expect((await scoutRun())?.isKeeper).toBe(false)
    const item = await h.heldDraft()
    const published = await h.call('publishItem', { ...item, sourceRunId: SCOUT_RUN }, reader)
    expect(published.isError).toBe(false)
    expect((await h.stored('posts', item.id)).sourceRunId).toBe(SCOUT_RUN)
    expect(await scoutRun()).toMatchObject({
      isKeeper: true,
      keptFor: `posts ${item.id}: ${item.title}`,
    })

    // Unpublished, then deleted: the run stays a keeper and the retention task keeps it
    await h.call('unpublishItem', item, reader)
    expect(await h.isPublished('posts', item.id)).toBe(false)
    expect((await scoutRun())?.isKeeper).toBe(true)
    await h.payload.delete({
      collection: 'posts',
      id: item.id,
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
    expect((await scoutRun())?.isKeeper).toBe(true)
    await deleteExpiredRuns(await createLocalReq({}, h.payload), NOW)
    expect(await scoutRun()).toBeDefined()
  })
})

describe('submitSuggestion with the run it was reviewed from', () => {
  it('holds an item naming a run the caller may not name, with the usual answer', async () => {
    await h.setSwitch(true)
    await h.expectDraft(h.item({ sourceRunId: 'no-such-run' }), HOLD.sourceRun)
    await h.expectDraft(h.item({ sourceRunId: SCOUT_RUN }), HOLD.sourceRun)
  })

  it('records a run it may name on a draft, which becomes a keeper once published', async () => {
    const { answer: stored } = await h.submit(h.item({ sourceRunId: RUN_ID }))
    if (!stored) throw new Error('The suggestion was refused')
    const answer = stored
    expect(answer).toMatchObject({ status: 'created', published: false })
    expect((await h.stored('posts', answer.id)).sourceRunId).toBe(RUN_ID)
    // Published later by staff
    await h.payload.update({
      collection: 'posts',
      id: answer.id,
      data: { _status: 'published' },
      user: h.admin,
      overrideAccess: false,
      context: NO_REVALIDATE,
    })
    const { docs } = await h.payload.find({
      collection: 'agent-runs',
      where: { runId: { equals: RUN_ID } },
      overrideAccess: true,
    })
    expect(docs[0]?.isKeeper).toBe(true)
    expect(docs[0]?.keptFor).toContain(`posts ${answer.id}:`)
  })
})

describe('the keeper mark', () => {
  it('is never written through the API, admins included', async () => {
    const run = await h.payload.create({
      collection: 'agent-runs',
      data: {
        runId: 'admin-made',
        agentName: 'Admin',
        pipelineVersion: 1,
        repoCommit: 'c'.repeat(40),
        status: 'succeeded',
        startedAt: '2026-12-01T00:00:00.000Z',
        isKeeper: true,
        keptFor: 'posts 1: Made up',
      },
      user: h.admin,
      overrideAccess: false,
    })
    expect(run.isKeeper).toBe(false)
    const updated = await h.payload.update({
      collection: 'agent-runs',
      id: run.id,
      data: { isKeeper: true },
      user: h.admin,
      overrideAccess: false,
    })
    expect(updated.isKeeper).toBe(false)
  })

  it('can filter the run log to keepers', async () => {
    const { docs } = await h.payload.find({
      collection: 'agent-runs',
      where: { isKeeper: { equals: true } },
      user: h.admin,
      overrideAccess: false,
    })
    expect(docs.map((doc) => doc.runId).sort()).toEqual([RUN_ID, SCOUT_RUN].sort())
  })
})
