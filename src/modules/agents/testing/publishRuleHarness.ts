import type { Payload } from 'payload'
import { expect } from 'vitest'

import {
  type Account,
  bootPayload,
  createAccount,
} from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey, mcpClient } from '@/platform/payload/testing/mcpRequest'

import { SAFETY_DEFINITION } from '../domain/publishRule.generated'
import type { Scope } from '../domain/scopes'

/**
 * Payload on in-memory SQLite set up for filing with every condition of the publish rule in place
 * (#1502, #2040): an admin, one agent account with two keys (one with the publish scope, one
 * without), its run, a category listed for direct publishing and one that is not. Every call goes
 * through the real MCP handler. Tests that use it mock `next/cache`, since a save refreshes the
 * site's pages.
 */

export const PUBLISHER = 'publish-rule-key-for-tests-0123456789'
export const SUGGESTER = 'suggest-only-key-for-tests-0123456789'
export const RUN_ID = 'connector-2026-12-01'

/** A complete routine judgment against the current safety definition. */
export const ROUTINE = {
  verdict: 'routine',
  reason: 'A holiday change to the trash collection day; no harm, danger or emergency.',
  definition: SAFETY_DEFINITION.version,
  stages: [{ stage: 'connector', verdict: 'routine', reason: 'A practical City reminder.' }],
  topics: [],
  flags: [],
}

type Collection = 'posts' | 'events'
type Answer = { status: string; id: number; published?: boolean }

export type PublishRuleHarness = Awaited<ReturnType<typeof bootPublishRule>>

export async function bootPublishRule() {
  const booted = await bootPayload()
  const payload: Payload = booted.payload
  const mcp = mcpClient(booted.config)
  const admin: Account = await createAccount(payload, 'admin', 'ana')
  const agent: Account = await createAccount(payload, 'agent', 'claude')
  const key = await createMcpKey(payload, admin, agent.id, PUBLISHER, {
    scopes: ['read', 'suggest', 'publish'],
  })
  await createMcpKey(payload, admin, agent.id, SUGGESTER)
  await payload.create({
    collection: 'agent-runs',
    data: {
      runId: RUN_ID,
      agentName: 'Claude',
      pipelineVersion: 1,
      repoCommit: 'a'.repeat(40),
      status: 'running',
      startedAt: '2026-12-01T11:00:00.000Z',
    },
    user: agent,
    overrideAccess: false,
  })
  const routine = await payload.create({
    collection: 'categories',
    data: { title: 'Trash & recycling', slug: 'trash-recycling' },
  })
  await payload.create({ collection: 'categories', data: { title: 'Politics', slug: 'politics' } })

  let next = 0
  /** A unique number for ids and slugs a test makes itself. */
  const unique = () => ++next
  /** A routine City post, ready to publish; `extra` changes or adds arguments. */
  const item = (extra: Record<string, unknown> = {}) => {
    const n = unique()
    return {
      collection: 'posts',
      title: `Holiday trash pickup moves a day ${n}`,
      bodyMarkdown: 'Pickup moves one day later in the week of the holiday.',
      summary: 'Trash and recycling pickup moves one day later this week.',
      categories: ['trash-recycling'],
      sourceName: 'City of Madison Streets Division',
      sourceUrl: 'https://www.cityofmadison.com/streets/trash-recycling/holiday-schedules',
      externalId: `city-streets-holiday-collection:${n}`,
      contentHash: n.toString(16).padStart(64, 'c'),
      audience: ['everyone'],
      runId: RUN_ID,
      judgment: ROUTINE,
      ...extra,
    }
  }

  const submit = async (args: Record<string, unknown>, apiKey = PUBLISHER) => {
    const result = await mcp.tool('submitSuggestion', args, apiKey)
    return { ...result, answer: result.isError ? null : (JSON.parse(result.text) as Answer) }
  }

  /** The answer of a call that must succeed. */
  const answerOf = async (args: Record<string, unknown>, apiKey = PUBLISHER) => {
    const { answer, text } = await submit(args, apiKey)
    if (!answer) throw new Error(`The call failed: ${text}`)
    return answer
  }

  const stored = (collection: Collection, id: number) =>
    payload.findByID({ collection, id, draft: true, depth: 0, overrideAccess: true })

  const isPublished = async (collection: Collection, id: number) =>
    (
      await payload.count({
        collection,
        where: { and: [{ id: { equals: id } }, { _status: { equals: 'published' } }] },
        overrideAccess: true,
      })
    ).totalDocs === 1

  const setSwitch = (directPublishing: boolean, categories = [routine.id]) =>
    payload.updateGlobal({
      slug: 'publish-rule-settings',
      data: { directPublishing, categories },
      overrideAccess: true,
    })

  const setScopes = (scopes: Scope[]) =>
    payload.update({
      collection: 'payload-mcp-api-keys',
      id: key.id,
      data: { scopes },
      user: admin,
      overrideAccess: false,
    })

  /** Submits `args` and checks it is stored as a held draft with `reason`, answered without an error. */
  async function expectDraft(args: Record<string, unknown>, reason: string, apiKey = PUBLISHER) {
    const answer = await answerOf(args, apiKey)
    expect(answer).toMatchObject({ status: 'created', published: false })
    const collection = args.collection as Collection
    const doc = await stored(collection, answer.id)
    expect(doc).toMatchObject({ _status: 'draft', moderationStatus: 'suggested' })
    expect(doc.publishDecision).toContain(reason)
    expect(await isPublished(collection, answer.id)).toBe(false)
  }

  return {
    payload,
    config: booted.config,
    mcp,
    admin,
    agent,
    unique,
    item,
    submit,
    answerOf,
    stored,
    isPublished,
    setSwitch,
    setScopes,
    expectDraft,
  }
}
