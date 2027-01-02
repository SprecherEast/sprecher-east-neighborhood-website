import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as flowsModule from '../application/ownersWord/ownersWordFlows'
import { createMcpOptions } from '../cms'
import type { OwnersWordFlowsFor } from '../cms/flows'
import type * as mcp from '../cms/mcp'
import type * as revisionTool from '../cms/tools/draftRevision'
import type * as publishTools from '../cms/tools/publishItem'
import type * as picturesTool from '../cms/tools/setPictures'
import type { SuggestionStores } from '../cms/tools/suggestionStores'
import type { OwnersWordStores } from '../application/ownersWord/ownersWordFlows'
import type { OwnersWordFlows } from '../domain/ownersWordPorts'
import { CONTENT_FOR_AGENTS, NO_ACCOUNTS } from './contentForAgents'
import { deskOf, heldItem, storesOf } from './ownersDesk'

/*
 * Least privilege where `cms.ts` binds the flows on the owner's word (#1934, #1935): publishing
 * gets each area's review desk cut down to `read` and `publish`, with the request's run log; taking
 * back gets it cut down to `read` and `takeBack`, and nothing else; a revision gets `read` and
 * `saveDraft` with the areas' body readers; pictures get `read` and `saveDraft` with the approved
 * library and the categories. None gets an intake's store, and only publishing the run log. And
 * where `cms/mcp.ts` wires the tools: each tool reaches only its own flow. The use cases are tested
 * on their own; this checks the binding and the wiring.
 */

/** The tools' options as `cms.ts` builds them, kept as given: the test calls `ownersWordFor` itself. */
vi.mock('../cms/mcp', async (importOriginal) => ({
  ...(await importOriginal<typeof mcp>()),
  createMcpOptions: (options: unknown) => options,
}))

/** The stores the flows were built on, as the binding handed them over. */
let handed: OwnersWordStores | undefined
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
vi.mock('../cms/tools/draftRevision', async (importOriginal) => {
  const real = await importOriginal<typeof revisionTool>()
  return {
    ...real,
    draftRevisionTool: (reach: Parameters<typeof real.draftRevisionTool>[0]) => {
      wired.set('draftRevision', reach)
      return real.draftRevisionTool(reach)
    },
  }
})
vi.mock('../cms/tools/setPictures', async (importOriginal) => {
  const real = await importOriginal<typeof picturesTool>()
  return {
    ...real,
    setPicturesTool: (reach: Parameters<typeof real.setPicturesTool>[0]) => {
      wired.set('setPictures', reach)
      return real.setPicturesTool(reach)
    },
  }
})

/** The request's run log, picture library and categories, as the adapter gives them. */
const runLog = { ownerOf: vi.fn() }
const library = { names: vi.fn(), mediaOf: vi.fn() }
const categories = { findLineage: vi.fn() }
vi.mock('../data/adapter', () => ({
  agentsAdapter: {
    runLogFor: () => runLog,
    pictureLibraryFor: () => library,
    categories: () => categories,
  },
}))

const req = { payload: {} } as PayloadRequest
const keys = (part: object | undefined) => Object.keys(part ?? {}).sort()

beforeEach(() => {
  handed = undefined
  wired.clear()
})

describe('the owner’s-word flows `cms.ts` binds', () => {
  it('give each flow only the desk methods it calls, and the run log only to publishing', () => {
    const suggestions = storesOf(deskOf(heldItem()), deskOf(heldItem())) as SuggestionStores
    const { ownersWordFor } = createMcpOptions({
      suggestions,
      contentForAgents: CONTENT_FOR_AGENTS,
      ...NO_ACCOUNTS,
    }) as unknown as {
      ownersWordFor: OwnersWordFlowsFor
    }

    expect(keys(ownersWordFor(req))).toEqual([
      'draftRevision',
      'publishItem',
      'setPictures',
      'unpublishItem',
    ])
    expect(keys(handed)).toEqual(['pictures', 'publish', 'revise', 'takeBack'])
    expect(keys(handed?.publish)).toEqual(['desks', 'runLog'])
    expect(handed?.publish.runLog).toBe(runLog)
    expect(keys(handed?.takeBack)).toEqual(['desks'])
    expect(keys(handed?.revise)).toEqual(['bodies', 'desks'])
    expect(keys(handed?.pictures)).toEqual(['categories', 'desks', 'library'])
    expect(handed?.pictures.library).toBe(library)
    expect(handed?.pictures.categories).toBe(categories)
    for (const collection of ['posts', 'events'] as const) {
      expect(keys(handed?.publish.desks[collection])).toEqual(['publish', 'read'])
      expect(keys(handed?.takeBack.desks[collection])).toEqual(['read', 'takeBack'])
      expect(keys(handed?.revise.desks[collection])).toEqual(['read', 'saveDraft'])
      expect(keys(handed?.pictures.desks[collection])).toEqual(['read', 'saveDraft'])
      // A body reader alone: reading Markdown stores nothing
      expect(typeof handed?.revise.bodies[collection]).toBe('function')
    }
  })
})

describe('the tools `cms/mcp.ts` wires', () => {
  it('hand each tool on the owner’s word only its own flow', async () => {
    const { createMcpOptions: realOptions } = await vi.importActual<typeof mcp>('../cms/mcp')
    const flows: OwnersWordFlows = {
      publishItem: vi.fn(),
      unpublishItem: vi.fn(),
      draftRevision: vi.fn(),
      setPictures: vi.fn(),
    }
    const unused = () => {
      throw new Error('Not reached by the tools on the owner’s word.')
    }
    realOptions({
      contentForAgents: CONTENT_FOR_AGENTS,
      accessFor: unused,
      findAgentUser: unused,
      flowsFor: unused,
      suggestFor: unused,
      reviewFor: unused,
      draftPicturesFor: unused,
      followUpsFor: unused,
      ownersWordFor: () => flows,
    })

    expect(keys(wired.get('publishItem')?.(req))).toEqual(['publishItem'])
    expect(keys(wired.get('unpublishItem')?.(req))).toEqual(['unpublishItem'])
    expect(keys(wired.get('draftRevision')?.(req))).toEqual(['draftRevision'])
    expect(keys(wired.get('setPictures')?.(req))).toEqual(['setPictures'])
  })
})
