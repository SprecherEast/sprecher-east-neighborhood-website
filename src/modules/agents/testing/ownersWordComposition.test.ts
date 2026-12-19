import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as flowsModule from '../application/ownersWord/ownersWordFlows'
import { createMcpOptions } from '../cms'
import type { OwnersWordFlowsFor } from '../cms/flows'
import type * as mcp from '../cms/mcp'
import type { SuggestionStores } from '../cms/tools/suggestionStores'
import type { PublishStores, TakeBackStores } from '../domain/ownersWordPorts'
import { deskOf, heldItem, storesOf } from './ownersDesk'

/*
 * Least privilege where `cms.ts` binds the flows on the owner's word (#1934): they get each area's
 * review desk cut down to `read`, `publish` and `takeBack`, never its draft save or its intake,
 * and the request's run log, so `publishItem` and `unpublishItem` reach nothing else of the
 * contract whatever they are given. The use cases are tested on their own; this checks the binding.
 */

/** The tools' options as `cms.ts` builds them, kept as given: the test calls `ownersWordFor` itself. */
vi.mock('../cms/mcp', async (importOriginal) => ({
  ...(await importOriginal<typeof mcp>()),
  createMcpOptions: (options: unknown) => options,
}))

/** The stores the flows were built on, as the binding handed them over. */
let handed: (PublishStores & TakeBackStores) | undefined
vi.mock('../application/ownersWord/ownersWordFlows', async (importOriginal) => {
  const real = await importOriginal<typeof flowsModule>()
  return {
    ownersWordFlows: (...args: Parameters<typeof real.ownersWordFlows>) => {
      handed = args[0]
      return real.ownersWordFlows(...args)
    },
  }
})

/** The request's run log, as the adapter gives it. */
const runLog = { ownerOf: vi.fn() }
vi.mock('../data/adapter', () => ({ agentsAdapter: { runLogFor: () => runLog } }))

const req = {} as PayloadRequest

describe('the owner’s-word flows `cms.ts` binds', () => {
  beforeEach(() => {
    handed = undefined
  })

  it('are handed the review desks’ read, publish and take-back alone, and the run log', () => {
    const posts = deskOf(heldItem())
    const events = deskOf(heldItem())
    const suggestions = storesOf(posts, events) as SuggestionStores
    const { ownersWordFor } = createMcpOptions({ suggestions }) as unknown as {
      ownersWordFor: OwnersWordFlowsFor
    }

    const flows = ownersWordFor(req)
    expect(Object.keys(flows).sort()).toEqual(['publishItem', 'unpublishItem'])
    expect(Object.keys(handed ?? {}).sort()).toEqual(['desks', 'runLog'])
    expect(handed?.runLog).toBe(runLog)
    for (const collection of ['posts', 'events'] as const) {
      expect(Object.keys(handed?.desks[collection] ?? {}).sort()).toEqual([
        'publish',
        'read',
        'takeBack',
      ])
    }
  })
})
