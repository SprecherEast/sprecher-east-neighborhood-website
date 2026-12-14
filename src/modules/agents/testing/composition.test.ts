import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SuggestedItem, Suggestions } from '@/platform/lib'

import type { SubmitStores } from '../application/suggestions/submitSuggestion'
import type * as flowsModule from '../application/suggestions/suggestionFlows'
import { createMcpOptions } from '../cms'
import type { SuggestionFlowsFor } from '../cms/flows'
import type * as mcp from '../cms/mcp'
import type { SuggestionStores } from '../cms/tools/suggestionStores'
import { type Harness, harness, POST } from './submitHarness'

/*
 * Least privilege where `cms.ts` binds the suggest flow (#1933): the flow gets each area's intake
 * and never its review desk, which publishes, takes back and saves with access bypassed. The tool
 * and `intakesOf` are tested on their own; this checks the binding itself, filing once through the
 * real flow on the fakes of `testing/submitHarness.ts`.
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

/** The adapter's run log, categories and settings, from the harness's fakes. */
let world: SubmitStores
vi.mock('../data/adapter', () => ({
  agentsAdapter: {
    runLogFor: () => world.runLog,
    categories: () => world.categories,
    publishRuleSettings: () => world.settings,
  },
}))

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

  it('is handed each area’s intake alone, and files without reaching a review desk', async () => {
    const posts = watched(h.posts, reached)
    const events = watched(h.events, reached)
    const suggestions = {
      posts: () => posts,
      events: () => events,
    } as unknown as SuggestionStores
    const { suggestFor } = createMcpOptions({ suggestions }) as unknown as {
      suggestFor: SuggestionFlowsFor
    }

    const flows = suggestFor(req)
    expect(handed?.suggestions.posts).toBe(h.posts.intake)
    expect(handed?.suggestions.events).toBe(h.events.intake)

    const caller = { id: '10', scopes: ['suggest' as const], credential: 'oauth' as const }
    const answer = await flows.submitSuggestion(caller, POST, vi.fn())
    expect(answer).toMatchObject({ status: 'created', published: false })
    expect(reached).not.toHaveBeenCalled()
  })
})
