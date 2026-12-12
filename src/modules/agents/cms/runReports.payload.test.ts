import type { Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import {
  type Account,
  bootPayload,
  createAccount,
  NO_REVALIDATE,
} from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey, mcpClient } from '@/platform/payload/testing/mcpRequest'

import { RUN_REPORT_MAX_LENGTH } from '../domain/runs'

/**
 * Run reports in the run log (#1698), over real MCP requests to Payload on in-memory SQLite: an
 * agent saves its full report into its own run and reads it back; a client with the `runs` scope
 * reads every agent's runs and changes none; and a suggestion records the run it came from. The
 * retention task is tested in `runRetention.payload.test.ts`.
 */

let payload: Payload
let mcp: ReturnType<typeof mcpClient>
let admin: Account
let scout: Account
let owner: Account

const SCOUT_KEY = 'scout-key-for-run-reports-0123456789ab'
const READER_KEY = 'reader-key-for-run-reports-0123456789'
const PLAIN_KEY = 'plain-key-for-run-reports-01234567890'
const WRITER_KEY = 'writer-key-for-run-reports-0123456789'
const RUN = {
  agentName: 'Scout',
  pipelineVersion: 1,
  repoCommit: 'a'.repeat(40),
  startedAt: '2026-12-04T22:00:00.000Z',
  status: 'running' as const,
}
const REPORT = '# Run header\n\nCommit abc, 12 sources polled.\n\n## Watch items\n\nNothing new.'
const SOURCE = { sourceName: 'City of Madison', sourceUrl: 'https://www.cityofmadison.com/e/7' }

beforeAll(async () => {
  const booted = await bootPayload()
  payload = booted.payload
  mcp = mcpClient(booted.config)
  admin = await createAccount(payload, 'admin', 'ana')
  scout = await createAccount(payload, 'agent', 'scout')
  owner = await createAccount(payload, 'agent', 'owners-tool')
  const other = await createAccount(payload, 'agent', 'other-tool')
  await createMcpKey(payload, admin, scout.id, SCOUT_KEY)
  await createMcpKey(payload, admin, owner.id, READER_KEY, { scopes: ['read', 'runs'] })
  await createMcpKey(payload, admin, other.id, PLAIN_KEY, { scopes: ['read', 'suggest'] })
  await createMcpKey(payload, admin, owner.id, WRITER_KEY, {
    scopes: ['read', 'suggest', 'runs'],
  })
  await payload.create({
    collection: 'categories',
    data: { title: 'Community', slug: 'community' },
  })
}, 60_000)

/** The JSON documents in a find answer. */
const docsIn = (text: string) =>
  text
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>)

const findRuns = async (key: string, runId: string) =>
  docsIn(
    (
      await mcp.tool(
        'findAgentRuns',
        { where: JSON.stringify({ runId: { equals: runId } }), limit: 10 },
        key,
      )
    ).text,
  )

describe('a run’s report', () => {
  it('is saved by its own agent through the run tools and read back from another session', async () => {
    const created = await mcp.tool('createAgentRuns', { ...RUN, runId: 'scout-r1' }, SCOUT_KEY)
    expect(created.isError).toBe(false)
    const [stored] = await findRuns(SCOUT_KEY, 'scout-r1')
    const update = await mcp.tool(
      'updateAgentRuns',
      { id: stored?.id, status: 'succeeded', report: REPORT },
      SCOUT_KEY,
    )
    expect(update.isError).toBe(false)
    // A new connection for the same agent, as another session would open
    const [again] = await findRuns(SCOUT_KEY, 'scout-r1')
    expect(again).toMatchObject({ runId: 'scout-r1', status: 'succeeded', report: REPORT })
  })

  it('is refused past its size cap, and the run keeps what it had', async () => {
    const [stored] = await findRuns(SCOUT_KEY, 'scout-r1')
    const tooLong = 'x'.repeat(RUN_REPORT_MAX_LENGTH + 1)
    const answer = await mcp.tool('updateAgentRuns', { id: stored?.id, report: tooLong }, SCOUT_KEY)
    expect(answer.text).not.toContain(tooLong)
    const run = await payload.findByID({
      collection: 'agent-runs',
      id: Number(stored?.id),
      overrideAccess: true,
    })
    expect(run.report).toBe(REPORT)
  })
})

describe('the runs scope', () => {
  it('lets a trusted client read another agent’s run and report', async () => {
    const [run] = await findRuns(READER_KEY, 'scout-r1')
    expect(run).toMatchObject({ runId: 'scout-r1', report: REPORT, agent: scout.id })
  })

  it('is off for a client without it: another agent’s runs stay out of sight', async () => {
    expect(await findRuns(PLAIN_KEY, 'scout-r1')).toEqual([])
  })

  it('writes nothing: no create or update is offered with it alone', async () => {
    const { tools } = await mcp.tools(READER_KEY)
    expect(tools).toContain('findAgentRuns')
    expect(tools).not.toContain('createAgentRuns')
    expect(tools).not.toContain('updateAgentRuns')
    const [run] = await findRuns(READER_KEY, 'scout-r1')
    const answer = await mcp.call(
      'tools/call',
      { name: 'updateAgentRuns', arguments: { id: run?.id, report: 'changed' } },
      READER_KEY,
    )
    expect(answer.status).toBe(403)
  })

  it('never lets a client that also suggests change another agent’s run', async () => {
    const [run] = await findRuns(WRITER_KEY, 'scout-r1')
    await mcp.tool('updateAgentRuns', { id: run?.id, report: 'changed' }, WRITER_KEY)
    const stored = await payload.findByID({
      collection: 'agent-runs',
      id: Number(run?.id),
      overrideAccess: true,
    })
    expect(stored.report).toBe(REPORT)
  })
})

describe('a client that reads every run', () => {
  it('still attaches suggestions and reports only to its own runs', async () => {
    const suggested = await mcp.tool(
      'submitSuggestion',
      {
        collection: 'posts',
        title: 'Borrowed run',
        bodyMarkdown: 'Text.',
        summary: 'A summary.',
        categories: ['community'],
        externalId: 'city:borrowed-1',
        contentHash: 'd'.repeat(64),
        audience: [],
        runId: 'scout-r1',
        ...SOURCE,
      },
      WRITER_KEY,
    )
    expect(suggested.isError).toBe(true)
    const reported = await mcp.tool(
      'reportItem',
      {
        runId: 'scout-r1',
        kind: 'needs-review',
        summary: 'Borrowed run.',
        evidence: [],
        flags: [],
        sourceUrl: SOURCE.sourceUrl,
      },
      WRITER_KEY,
    )
    expect(reported.isError).toBe(true)
    const stored = await payload.count({
      collection: 'posts',
      where: { externalId: { equals: 'city:borrowed-1' } },
      overrideAccess: true,
    })
    expect(stored.totalDocs).toBe(0)
  })
})

describe('a suggestion', () => {
  it('records the run it came from, which no caller can set', async () => {
    const answer = await mcp.tool(
      'submitSuggestion',
      {
        collection: 'posts',
        title: 'Library hours change',
        bodyMarkdown: 'New hours from Monday.',
        summary: 'The library opens an hour later from Monday.',
        categories: ['community'],
        externalId: 'city:hours-1',
        contentHash: 'b'.repeat(64),
        audience: [],
        runId: 'scout-r1',
        ...SOURCE,
      },
      SCOUT_KEY,
    )
    const { id } = JSON.parse(answer.text) as { id: number }
    const post = await payload.findByID({
      collection: 'posts',
      id,
      draft: true,
      overrideAccess: true,
    })
    expect(post.agentRunId).toBe('scout-r1')
    await expect(
      payload.update({
        collection: 'posts',
        id,
        data: { agentRunId: 'other-run' },
        draft: true,
        user: admin,
        overrideAccess: false,
        context: NO_REVALIDATE,
      }),
    ).resolves.toBeTruthy()
    const after = await payload.findByID({ collection: 'posts', id, draft: true, user: admin })
    expect(after.agentRunId).toBe('scout-r1')
  })
})
