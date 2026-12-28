import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SuggestedItem, Suggestions } from '@/platform/lib'

import type * as upkeepModule from '../application/runs/runUpkeep'
import type { SubmitStores } from '../application/suggestions/submitSuggestion'
import type * as flowsModule from '../application/suggestions/suggestionFlows'
import {
  createAgentReviewItems,
  createMcpOptions,
  createRunRetentionTask,
  withRunKeepers,
} from '../cms'
import type * as reviewItems from '../cms/agentReviewItems'
import type { AccessTokenFlowsFor, SuggestionFlowsFor } from '../cms/flows'
import type * as keepers from '../cms/keepers'
import type * as mcp from '../cms/mcp'
import type * as retention from '../cms/runRetention'
import type { SuggestionStores } from '../cms/tools/suggestionStores'
import type { OAuthStores, PublishedReads, RunLog } from '../domain/ports'
import { CONTENT_FOR_AGENTS, NO_ACCOUNTS } from './contentForAgents'
import { contractOf } from './publishedContracts'
import { fakeClient, inMemoryOAuthStores } from './inMemoryOAuthStores'
import { type Harness, harness, POST } from './submitHarness'

/*
 * Least privilege where `cms.ts` binds the suggest flow (#1933): the flow gets each area's intake
 * and never its review desk, which publishes, takes back and saves with access bypassed, nor the
 * publish rule's settings, since filing never publishes (#2040). The tool and `intakesOf` are
 * tested on their own; this checks the binding itself, filing once through the real flow on the
 * fakes of `testing/submitHarness.ts`. And where it binds the run log's keeper
 * hooks, report hook and retention task (#1874, #1931): each gets only the upkeep flows it calls,
 * built on the request's run log and the contracts' published reads alone (`publishedOf`), never
 * an intake or a review desk.
 */

/** The tools' options as `cms.ts` builds them, kept as given: the test calls `suggestFor` itself. */
vi.mock('../cms/mcp', async (importOriginal) => ({
  ...(await importOriginal<typeof mcp>()),
  createMcpOptions: (options: unknown) => options,
}))

/** The stores the flow was built on, as the binding handed them over. */
let handed: SubmitStores | undefined
vi.mock('../application/suggestions/suggestionFlows', async (importOriginal) => {
  const real = await importOriginal<typeof flowsModule>()
  return {
    suggestionFlows: (stores: SubmitStores) => {
      handed = stores
      return real.suggestionFlows(stores)
    },
  }
})

/** The adapter's run log and categories, from the harness's fakes. */
let world: SubmitStores
vi.mock('../data/adapter', () => ({
  agentsAdapter: {
    runLogFor: () => world.runLog,
    categories: () => world.categories,
    oauthStores: () => signInStores,
  },
}))

/** The sign-in's stores, for the check of an access token. */
let signInStores: OAuthStores

/** The run log and published reads each upkeep was built on, as `cms.ts` handed them over. */
const builtOn: { runLog: RunLog; published: PublishedReads }[] = []
vi.mock('../application/runs/runUpkeep', async (importOriginal) => {
  const real = await importOriginal<typeof upkeepModule>()
  return {
    runUpkeep: (runLog: RunLog, published: PublishedReads) => {
      builtOn.push({ runLog, published })
      return real.runUpkeep(runLog, published)
    },
  }
})

/** The upkeep each run log part was handed, by part, as `cms.ts` handed it over. */
type Reach = (req: PayloadRequest) => object
const handedReach = new Map<string, Reach>()
vi.mock('../cms/keepers', async (importOriginal) => {
  const real = await importOriginal<typeof keepers>()
  return {
    ...real,
    withRunKeepers: (reach: Parameters<typeof real.withRunKeepers>[0]) => {
      handedReach.set('keepers', reach)
      return real.withRunKeepers(reach)
    },
  }
})
vi.mock('../cms/runRetention', async (importOriginal) => {
  const real = await importOriginal<typeof retention>()
  return {
    ...real,
    createRunRetentionTask: (reach: Parameters<typeof real.createRunRetentionTask>[0]) => {
      handedReach.set('retention', reach)
      return real.createRunRetentionTask(reach)
    },
  }
})
vi.mock('../cms/agentReviewItems', async (importOriginal) => {
  const real = await importOriginal<typeof reviewItems>()
  return {
    ...real,
    agentReviewItems: (...args: Parameters<typeof real.agentReviewItems>) => {
      handedReach.set('reports', args[1])
      return real.agentReviewItems(...args)
    },
  }
})

const req = {} as PayloadRequest

/** A contract whose desk is a spy on every method, and whose `desk` property counts each read. */
function watched<Suggestion extends SuggestedItem, Draft, Changes>(
  contract: Suggestions<Suggestion, Draft, Changes>,
  reached: (what: string) => void,
): Suggestions<Suggestion, Draft, Changes> {
  for (const method of Object.keys(contract.desk)) {
    vi.spyOn(contract.desk, method as keyof typeof contract.desk).mockImplementation(async () => {
      reached(`desk.${method}`)
      throw new Error('The suggest flow reached the review desk.')
    })
  }
  return {
    intake: contract.intake,
    published: contract.published,
    get desk() {
      reached('desk')
      return contract.desk
    },
  }
}

describe('the suggest flow `cms.ts` binds', () => {
  let h: Harness
  const reached = vi.fn()

  beforeEach(() => {
    h = harness()
    world = h.stores()
    handed = undefined
    reached.mockReset()
  })

  it('is handed each area’s intake alone, and files a draft without reaching a review desk', async () => {
    const posts = watched(h.posts, reached)
    const events = watched(h.events, reached)
    const suggestions = {
      posts: () => posts,
      events: () => events,
    } as unknown as SuggestionStores
    const { suggestFor } = createMcpOptions({
      suggestions,
      contentForAgents: CONTENT_FOR_AGENTS,
      ...NO_ACCOUNTS,
    }) as unknown as {
      suggestFor: SuggestionFlowsFor
    }

    const flows = suggestFor(req)
    expect(handed?.suggestions.posts).toBe(h.posts.intake)
    expect(handed?.suggestions.events).toBe(h.events.intake)
    // Filing never publishes (#2040), so it is not handed the publish rule's settings either
    expect(Object.keys(handed ?? {}).sort()).toEqual(['categories', 'runLog', 'suggestions'])

    const caller = { id: '10', scopes: ['suggest' as const], credential: 'oauth' as const }
    const answer = await flows.submitSuggestion(caller, POST)
    expect(answer).toMatchObject({ status: 'created', published: false })
    expect(reached).not.toHaveBeenCalled()
  })
})

describe('the check of an access token `cms.ts` binds (#1936)', () => {
  it('asks Accounts’ reader for that request, and is a no once it says no', async () => {
    const resource = 'https://sprechereast.com/api/mcp'
    signInStores = inMemoryOAuthStores({ clients: [fakeClient({ id: '3', agentId: '1' })] })
    await signInStores.credentials.save({
      kind: 'access',
      secret: 'sea_x',
      family: 'f',
      clientId: '3',
      agentId: '1',
      consentedBy: null,
      resource,
      scope: ['read'],
      expiresAt: new Date(Date.now() + 60_000),
    })
    let isAgent = true
    const find = vi.fn(async () => ({ name: 'scout', isAgent }))
    const agentAccounts = vi.fn(() => ({ find }))
    const { accessFor } = createMcpOptions({
      suggestions: {} as SuggestionStores,
      contentForAgents: CONTENT_FOR_AGENTS,
      ...NO_ACCOUNTS,
      agentAccounts,
    }) as unknown as { accessFor: AccessTokenFlowsFor }

    const check = () => accessFor(req).checkAccessToken('sea_x', resource)
    expect(await check()).toMatchObject({ ok: true, agentId: '1' })
    expect(agentAccounts).toHaveBeenCalledWith(req)
    expect(find).toHaveBeenCalledWith('1')
    isAgent = false
    expect(await check()).toEqual({ ok: false })
  })
})

describe('the run log parts `cms.ts` binds', () => {
  it('hand each hook and the task only its upkeep flows, built on the published reads alone', async () => {
    const reached = vi.fn()
    const posts = contractOf(reached)
    const events = contractOf(reached)
    const suggestions = { posts: () => posts, events: () => events } as unknown as SuggestionStores
    world = harness().stores()
    handedReach.clear()
    builtOn.length = 0

    const keep = withRunKeepers({ suggestions })
    expect(keep({ slug: 'posts', fields: [] }).hooks?.afterChange).toHaveLength(1)
    expect(createRunRetentionTask({ suggestions }).slug).toBe('deleteExpiredAgentRuns')
    expect(createAgentReviewItems({ suggestions }).slug).toBe('agent-review-items')

    const flowsOf = (part: string) => Object.keys(handedReach.get(part)?.(req) ?? {}).sort()
    expect(flowsOf('keepers')).toEqual(['refreshAfterItem'])
    expect(flowsOf('reports')).toEqual(['refreshKeepers'])
    expect(flowsOf('retention')).toEqual(['deleteExpiredRuns', 'refreshEveryKeeper'])

    expect(builtOn).toHaveLength(3)
    for (const { runLog, published } of builtOn) {
      expect(runLog).toBe(world.runLog)
      expect(Object.keys(published)).toEqual(['events', 'posts'])
      for (const [collection, own] of [
        ['posts', posts],
        ['events', events],
      ] as const) {
        const part = published[collection]
        expect(Object.keys(part).sort()).toEqual(['among', 'fromRuns'])
        await part.fromRuns(['run-a'])
        expect(own.published.fromRuns).toHaveBeenLastCalledWith(['run-a'])
      }
    }
    expect(reached).not.toHaveBeenCalled()
  })
})
