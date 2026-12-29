import { sql } from '@payloadcms/db-sqlite'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type Account, createAccount } from '@/platform/payload/testing/inMemoryPayload'
import { createMcpKey } from '@/platform/payload/testing/mcpRequest'
import { sqlRows } from '@/platform/payload/testing/sqlRows'

import { OAUTH_CLIENTS } from '../domain/oauth/constants'
import { REVIEWED } from '../domain/review.fixtures'
import type { Scope } from '../domain/scopes'
import { registerClient, signIn } from '../testing/oauthFlow'
import { bootPublishRule, type PublishRuleHarness, SUGGESTER } from '../testing/publishRuleHarness'

// The site refreshes its pages after a save, which needs Next.js; here it is a no-op
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/**
 * The `review` scope at `/api/mcp` (#2044), through the real REST handler: a client or key holding
 * it with `suggest`, `publish` or `runs` is refused on save; a key, or a client and its token, that
 * got both anyway is served without `review` (fails closed); a reviewer's OAuth connection is
 * offered only the review tools, and records a review of another agent's draft under its own
 * account, which the server sets; and no API key is offered them, whatever its scopes, since the
 * site's publisher counts only an OAuth reviewer's review (#1976).
 */

let h: PublishRuleHarness
let reviewer: Account
let reviewerToken: string

const READ = ['findCategories', 'findEvents', 'findPosts']
const REVIEW = ['findReviewQueue', 'recordReview']
const REVIEWER_KEY = 'reviewer-key-for-tests-0123456789abcdef'
const BOTH_KEY = 'both-scopes-key-for-tests-0123456789ab'
const RUNS_KEY = 'runs-review-key-for-tests-0123456789ab'

const call = (name: string, args: Record<string, unknown>, credential: string) =>
  h.mcp.tool(name, args, credential)
const json = async (name: string, args: Record<string, unknown>, credential: string) => {
  const result = await call(name, args, credential)
  if (result.isError) throw new Error(`The call failed: ${result.text}`)
  return JSON.parse(result.text) as Record<string, unknown>
}

beforeAll(async () => {
  h = await bootPublishRule()
  reviewer = await createAccount(h.payload, 'agent', 'reviewer')
  const clientId = await registerClient(h.payload, h.admin, reviewer, {
    name: 'Reviewer',
    scopes: ['read', 'review'],
  })
  reviewerToken = (await signIn(h.payload, h.admin, clientId, 'read review')).body.access_token
  await createMcpKey(h.payload, h.admin, reviewer.id, REVIEWER_KEY, { scopes: ['read', 'review'] })
})

/** The reason a save was refused for its scopes, as Payload's validation error carries it. */
async function scopesRefusal(save: Promise<unknown>): Promise<string> {
  const error = await save.then(
    () => null,
    (caught: unknown) => caught as { data?: { errors?: { path: string; message: string }[] } },
  )
  return error?.data?.errors?.find((each) => each.path === 'scopes')?.message ?? 'saved'
}

describe('saving review with suggest, publish or runs', () => {
  const refused =
    /^Review can’t be held with (suggest|publish|runs|suggest or publish): the reviewer/

  it.each<[Scope[]]>([
    [['read', 'review', 'suggest']],
    [['review', 'publish']],
    [['read', 'runs', 'review']],
  ])('refuses a new client with %j', async (scopes) => {
    expect(await scopesRefusal(registerClient(h.payload, h.admin, reviewer, { scopes }))).toMatch(
      refused,
    )
  })

  it('refuses a change that adds it to a client, and leaves the record as it was', async () => {
    const clientId = await registerClient(h.payload, h.admin, reviewer, { scopes: ['read'] })
    const { docs } = await h.payload.find({
      collection: OAUTH_CLIENTS,
      where: { clientId: { equals: clientId } },
      overrideAccess: true,
    })
    const id = docs[0]?.id ?? 0
    const update = (scopes: Scope[]) =>
      h.payload.update({
        collection: OAUTH_CLIENTS,
        id,
        data: { scopes },
        user: h.admin,
        overrideAccess: false,
      })
    expect(await scopesRefusal(update(['read', 'review', 'publish']))).toMatch(refused)
    expect(await scopesRefusal(update(['read', 'review', 'runs']))).toMatch(refused)
    expect((await update(['read', 'review'])).scopes).toEqual(['read', 'review'])
  })

  it('refuses a new key, and a change to one, with both', async () => {
    const owner = await createAccount(h.payload, 'agent', 'keyed')
    expect(
      await scopesRefusal(
        createMcpKey(h.payload, h.admin, owner.id, 'refused-key-0123456789abcdef', {
          scopes: ['read', 'suggest', 'review'],
        }),
      ),
    ).toMatch(refused)
    const key = await createMcpKey(h.payload, h.admin, owner.id, 'kept-key-0123456789abcdef', {
      scopes: ['read', 'suggest'],
    })
    expect(
      await scopesRefusal(
        h.payload.update({
          collection: 'payload-mcp-api-keys',
          id: key.id,
          data: { scopes: ['read', 'suggest', 'review'] },
          user: h.admin,
          overrideAccess: false,
        }),
      ),
    ).toMatch(refused)
    expect(
      await scopesRefusal(
        createMcpKey(h.payload, h.admin, owner.id, 'runs-key-0123456789abcdef', {
          scopes: ['read', 'runs', 'review'],
        }),
      ),
    ).toMatch(refused)
  })
})

describe('a record that holds both anyway', () => {
  it('is served without review: neither offered nor callable (fails closed)', async () => {
    const owner = await createAccount(h.payload, 'agent', 'legacy')
    const key = await createMcpKey(h.payload, h.admin, owner.id, BOTH_KEY, {
      scopes: ['read', 'suggest'],
    })
    // Past every save check, as a row written straight to the database would be
    await sqlRows(
      h.payload,
      sql.raw(
        `INSERT INTO payload_mcp_api_keys_scopes ("order", parent_id, value) VALUES (3, ${key.id}, 'review')`,
      ),
    )
    const { tools } = await h.mcp.tools(BOTH_KEY)
    expect(tools).toContain('submitSuggestion')
    expect(tools.filter((name) => REVIEW.includes(name))).toEqual([])
    const result = await h.mcp.call(
      'tools/call',
      { name: 'findReviewQueue', arguments: {} },
      BOTH_KEY,
    )
    // A key is refused the review tools whatever its scopes, so no scope challenge is sent (#1976)
    expect(result.status).toBe(403)
    expect(result.headers.get('WWW-Authenticate')).toBeNull()
  })

  it('drops review from an OAuth client and its token that hold it beside suggest', async () => {
    const owner = await createAccount(h.payload, 'agent', 'legacy-client')
    const clientId = await registerClient(h.payload, h.admin, owner, {
      name: 'Legacy',
      scopes: ['read', 'suggest'],
    })
    // Past every save check: the client's record holds both, so the token can be given both
    await sqlRows(
      h.payload,
      sql.raw(
        `INSERT INTO oauth_clients_scopes ("order", parent_id, value)
         SELECT 3, id, 'review' FROM oauth_clients WHERE client_id = '${clientId}'`,
      ),
    )
    const token = (await signIn(h.payload, h.admin, clientId, 'read suggest review')).body
      .access_token
    const [held] = await sqlRows<{ scope: string }>(
      h.payload,
      sql.raw(
        `SELECT t.scope FROM oauth_tokens t JOIN oauth_clients c ON c.id = t.client_id
         WHERE c.client_id = '${clientId}' AND t.kind = 'access'`,
      ),
    )
    expect(held?.scope.split(' ').sort()).toEqual(['read', 'review', 'suggest'])
    const { tools } = await h.mcp.tools(token)
    expect(tools).toContain('submitSuggestion')
    expect(tools.filter((name) => REVIEW.includes(name))).toEqual([])
    const result = await h.mcp.call('tools/call', { name: 'recordReview', arguments: {} }, token)
    expect(result.status).toBe(403)
    expect(result.headers.get('WWW-Authenticate')).toContain('scope="review"')
  })

  it('is served without review beside runs too, keeping the run log read', async () => {
    const owner = await createAccount(h.payload, 'agent', 'reader')
    const key = await createMcpKey(h.payload, h.admin, owner.id, RUNS_KEY, {
      scopes: ['read', 'runs'],
    })
    await sqlRows(
      h.payload,
      sql.raw(
        `INSERT INTO payload_mcp_api_keys_scopes ("order", parent_id, value) VALUES (3, ${key.id}, 'review')`,
      ),
    )
    const { tools } = await h.mcp.tools(RUNS_KEY)
    expect(tools).toContain('findAgentRuns')
    expect(tools.filter((name) => REVIEW.includes(name))).toEqual([])
  })
})

describe('which tools each connection is offered', () => {
  it('offers a reviewer’s client the read and review tools, and nothing else', async () => {
    expect((await h.mcp.tools(reviewerToken)).tools).toEqual([...READ, ...REVIEW].sort())
  })

  it.each(REVIEW)(
    'offers a key holding review only the read tools, and refuses its call to %s (#1976)',
    async (name) => {
      expect((await h.mcp.tools(REVIEWER_KEY)).tools).toEqual(READ)
      const result = await h.mcp.call('tools/call', { name, arguments: {} }, REVIEWER_KEY)
      expect(result.status).toBe(403)
    },
  )

  it('never offers a key with only suggest the review tools, and refuses their call', async () => {
    const { tools } = await h.mcp.tools(SUGGESTER)
    expect(tools).toContain('setDraftPictures')
    expect(tools.filter((name) => REVIEW.includes(name))).toEqual([])
    const result = await h.mcp.call(
      'tools/call',
      { name: 'recordReview', arguments: {} },
      SUGGESTER,
    )
    expect(result.status).toBe(403)
  })
})

describe('a review through the reviewer’s connection', () => {
  it('reads another agent’s draft and records it under the reviewer’s own account', async () => {
    const filed = await h.answerOf(h.item({ activeUntil: '2026-12-26' }), SUGGESTER)
    const queue = (await json('findReviewQueue', { limit: 5 }, reviewerToken)) as {
      status: string
      items: Array<{
        id: number
        title: string
        version: string
        collection: string
        activeUntil: string | null
      }>
    }
    expect(queue.status).toBe('queue')
    const packet = queue.items.find((item) => item.id === filed.id)
    if (!packet) throw new Error('The filed draft is not in the queue')
    // The day the suggestion was filed with, through the store and back (#2206)
    expect(packet.activeUntil).toBe('2026-12-26')
    const kept = await json(
      'recordReview',
      {
        collection: packet.collection,
        id: packet.id,
        title: packet.title,
        version: packet.version,
        judgment: REVIEWED,
      },
      reviewerToken,
    )
    expect(kept).toMatchObject({ status: 'recorded', id: expect.any(Number) })
    const review = await h.payload.findByID({
      collection: 'agent-reviews',
      id: Number(kept.id),
      depth: 0,
      overrideAccess: true,
    })
    expect(review).toMatchObject({
      status: 'pending',
      reviewer: reviewer.id,
      itemCollection: 'posts',
      itemId: filed.id,
    })
  })

  it('refuses a stale version and an unreadable judgment in fixed words', async () => {
    const filed = await h.answerOf(h.item(), SUGGESTER)
    const title = String((await h.stored('posts', filed.id)).title)
    const base = { collection: 'posts', id: filed.id, title, judgment: REVIEWED }
    const stale = await call('recordReview', { ...base, version: 'old' }, reviewerToken)
    expect(stale.text).toContain('the draft changed after that version was read')
    const unreadable = await call(
      'recordReview',
      { ...base, version: 'old', judgment: { verdict: 'routine' } },
      reviewerToken,
    )
    expect(unreadable.text).toContain('the judgment must be complete')
  })
})
