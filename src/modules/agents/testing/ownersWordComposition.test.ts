import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as flowsModule from '../application/ownersWord/ownersWordFlows'
import { createMcpOptions } from '../cms'
import type { OwnersWordFlowsFor } from '../cms/flows'
import type * as mcp from '../cms/mcp'
import type * as publishTools from '../cms/tools/publishItem'
import type { SuggestionStores } from '../cms/tools/suggestionStores'
import type { OwnersWordFlows, PublishStores, TakeBackStores } from '../domain/ownersWordPorts'
import { deskOf, heldItem, storesOf } from './ownersDesk'

/*
 * Least privilege where `cms.ts` binds the flows on the owner's word (#1934): publishing gets each
 * area's review desk cut down to `read` and `publish`, with the request's run log; taking back gets
 * it cut down to `read` and `takeBack`, and nothing else; neither gets a draft save or an intake.
 * And where `cms/mcp.ts` wires the tools: each tool reaches only its own flow. The use cases are
 * tested on their own; this checks the binding and the wiring.
 */

/** The tools' options as `cms.ts` builds them, kept as given: the test calls `ownersWordFor` itself. */
vi.mock('../cms/mcp', async (importOriginal) => ({
  ...(await importOriginal<typeof mcp>()),
  createMcpOptions: (options: unknown) => options,
}))

/** The stores the flows were built on, as the binding handed them over. */
let handed: { publish: PublishStores; takeBack: TakeBackStores } | undefined
vi.mock('../application/ownersWord/ownersWordFlows', async (importOriginal) => {
  const real = await importOriginal<typeof flowsModule>()
  return {
    ownersWordFlows: (...args: Parameters<typeof real.ownersWordFlows>) => {
      handed = args[0]
      return real.ownersWordFlows(...args)
    },
  }
})

/** What `cms/mcp.ts` hands each tool on the owner's word, by tool. */
type Reach = (req: PayloadRequest) => object
const wired = new Map<string, Reach>()
vi.mock('../cms/tools/publishItem', async (importOriginal) => {
  const real = await importOriginal<typeof publishTools>()
  return {
    ...real,
    publishItemTool: (reach: Parameters<typeof real.publishItemTool>[0]) => {
      wired.set('publishItem', reach)
      return real.publishItemTool(reach)
    },
    unpublishItemTool: (reach: Parameters<typeof real.unpublishItemTool>[0]) => {
      wired.set('unpublishItem', reach)
      return real.unpublishItemTool(reach)
    },
  }
})

/** The request's run log, as the adapter gives it. */
const runLog = { ownerOf: vi.fn() }
vi.mock('../data/adapter', () => ({ agentsAdapter: { runLogFor: () => runLog } }))

const req = {} as PayloadRequest
const keys = (part: object | undefined) => Object.keys(part ?? {}).sort()

beforeEach(() => {
  handed = undefined
  wired.clear()
})

describe('the owner’s-word flows `cms.ts` binds', () => {
  it('give each flow only the desk methods it calls, and the run log only to publishing', () => {
    const suggestions = storesOf(deskOf(heldItem()), deskOf(heldItem())) as SuggestionStores
    const { ownersWordFor } = createMcpOptions({ suggestions }) as unknown as {
      ownersWordFor: OwnersWordFlowsFor
    }

    expect(keys(ownersWordFor(req))).toEqual(['publishItem', 'unpublishItem'])
    expect(keys(handed)).toEqual(['publish', 'takeBack'])
    expect(keys(handed?.publish)).toEqual(['desks', 'runLog'])
    expect(handed?.publish.runLog).toBe(runLog)
    expect(keys(handed?.takeBack)).toEqual(['desks'])
    for (const collection of ['posts', 'events'] as const) {
      expect(keys(handed?.publish.desks[collection])).toEqual(['publish', 'read'])
      expect(keys(handed?.takeBack.desks[collection])).toEqual(['read', 'takeBack'])
    }
  })
})

describe('the tools `cms/mcp.ts` wires', () => {
  it('hand each tool on the owner’s word only its own flow', async () => {
    const { createMcpOptions: realOptions } = await vi.importActual<typeof mcp>('../cms/mcp')
    const flows: OwnersWordFlows = { publishItem: vi.fn(), unpublishItem: vi.fn() }
    const unused = () => {
      throw new Error('Not reached by the tools on the owner’s word.')
    }
    realOptions({
      suggestions: storesOf(deskOf(heldItem()), deskOf(heldItem())) as SuggestionStores,
      flowsFor: unused,
      suggestFor: unused,
      reviewFor: unused,
      draftPicturesFor: unused,
      ownersWordFor: () => flows,
    })

    expect(keys(wired.get('publishItem')?.(req))).toEqual(['publishItem'])
    expect(keys(wired.get('unpublishItem')?.(req))).toEqual(['unpublishItem'])
  })
})
