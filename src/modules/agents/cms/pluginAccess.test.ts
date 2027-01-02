import type { MCPPluginConfig } from '@payloadcms/plugin-mcp'
import { describe, expect, it } from 'vitest'

import { ITEM_KINDS, OPERATIONS, SCOPES, grantsOperation, scopesGranting } from '../domain/scopes'
import { CEILING, NO_TOOLS } from './pluginAccess.fixtures'
import { accessFromOptions, narrowAccess, TOOL_ACCESS_KEY } from './pluginAccess'

/**
 * The scopes as the MCP plugin reads them (#1937): its boxes, a collection's operations under the
 * camel-cased slug and the custom tools under `payload-mcp-tool`. What each scope grants, in the
 * area's own words, is tested in `domain/scopes.test.ts`; the whole table of answers in
 * `scopes.table.test.ts`.
 */

/** The plugin's name for a collection's tool (`find` on `agent-runs` is `findAgentRuns`). */
const pluginToolName = (operation: string, slug: string) =>
  operation + slug.replace(/(^|[-_\s]+)(.)/g, (_, _sep: string, chr: string) => chr.toUpperCase())

describe('narrowAccess', () => {
  it('read finds published content and does nothing else', () => {
    const access = narrowAccess(CEILING, ['read'])
    expect(access.events).toEqual({ find: true, create: false, update: false, delete: false })
    expect(access.posts).toMatchObject({ find: true, create: false })
    expect(access.categories).toMatchObject({ find: true, create: false })
    expect(access.agentRuns).toEqual({ find: false, create: false, update: false, delete: false })
    expect(access['payload-mcp-tool']).toEqual(NO_TOOLS)
  })

  it('suggest gives its tools and the run log they attach to, and reads nothing else', () => {
    const access = narrowAccess(CEILING, ['suggest'])
    expect(access['payload-mcp-tool']).toEqual({
      ...NO_TOOLS,
      submitSuggestion: true,
      reportItem: true,
      setDraftPictures: true,
      findFollowUps: true,
      saveFollowUps: true,
    })
    expect(access.agentRuns).toEqual({ find: true, create: true, update: true, delete: false })
    expect(access.events).toMatchObject({ find: false })
  })

  it('gives nothing when there are no scopes (fails closed)', () => {
    const access = narrowAccess(CEILING, [])
    const allowed = Object.values(access).flatMap((value) => Object.values(value))
    expect(allowed).not.toContain(true)
  })

  it('never widens: a box that is not ticked stays off whatever the scope', () => {
    const ceiling = {
      ...CEILING,
      events: { find: false },
      'payload-mcp-tool': { reportItem: true },
    }
    const access = narrowAccess(ceiling, [...SCOPES])
    expect(access.events).toMatchObject({ find: false })
    expect(access['payload-mcp-tool']).toEqual({ ...NO_TOOLS, reportItem: true })
  })

  it('publish offers an OAuth client its tools on the owner’s word and no collection box (#1502, #1659, #1671)', () => {
    const access = narrowAccess(CEILING, ['publish'], 'oauth')
    expect(access['payload-mcp-tool']).toEqual({
      ...NO_TOOLS,
      publishItem: true,
      unpublishItem: true,
      setPictures: true,
      draftRevision: true,
    })
    const { 'payload-mcp-tool': _tools, ...collections } = access
    expect(Object.values(collections).flatMap((value) => Object.values(value))).not.toContain(true)
  })

  it('never offers an API key the tools on the owner’s word, whatever its scopes (#1659)', () => {
    expect(narrowAccess(CEILING, [...SCOPES], 'key')['payload-mcp-tool']).toMatchObject({
      publishItem: false,
      unpublishItem: false,
      setPictures: false,
      draftRevision: false,
      submitSuggestion: true,
    })
    expect(narrowAccess(CEILING, [...SCOPES])['payload-mcp-tool']).toMatchObject({
      publishItem: false,
    })
  })

  it('never lets any scope create, change or delete events, posts or categories', () => {
    for (const scopes of [[...SCOPES], ['publish'], ['read'], ['suggest']] as string[][]) {
      const access = narrowAccess(CEILING, scopes)
      for (const key of ['events', 'posts', 'categories'] as const) {
        expect(access[key]).toMatchObject({ create: false, update: false, delete: false })
      }
    }
  })

  it('ignores a scope it does not know', () => {
    for (const unknown of ['mcp', 'admin', 'Publish', '']) {
      const access = narrowAccess(CEILING, [unknown])
      expect(Object.values(access).flatMap((value) => Object.values(value))).not.toContain(true)
    }
  })

  it('does not read a missing or odd ceiling as a grant', () => {
    expect(narrowAccess({}, ['read']).events).toMatchObject({ find: false })
    expect(
      narrowAccess({ events: 'yes', 'payload-mcp-tool': null }, ['read']).events,
    ).toMatchObject({ find: false })
  })
})

describe('the runs scope’s boxes', () => {
  it('only finds runs: no write, no tool, no content', () => {
    const access = narrowAccess(CEILING, ['runs'], 'oauth')
    expect(access.agentRuns).toEqual({ find: true, create: false, update: false, delete: false })
    const { agentRuns: _runs, ...rest } = access
    expect(Object.values(rest).flatMap((value) => Object.values(value))).not.toContain(true)
  })

  it('never lets it create, change or delete events, posts or categories', () => {
    const access = narrowAccess(CEILING, ['runs'])
    for (const key of ['events', 'posts', 'categories'] as const) {
      expect(access[key]).toMatchObject({ create: false, update: false, delete: false })
    }
  })
})

describe('the review scope’s boxes', () => {
  it('offers only the two review tools, with no collection box, to an OAuth client', () => {
    const access = narrowAccess(CEILING, ['review'], 'oauth')
    expect(access['payload-mcp-tool']).toEqual({
      ...NO_TOOLS,
      findReviewQueue: true,
      recordReview: true,
    })
    const { 'payload-mcp-tool': _tools, ...collections } = access
    expect(Object.values(collections).flatMap((value) => Object.values(value))).not.toContain(true)
  })

  it('offers an API key holding it nothing, since only an OAuth reviewer’s review counts (#1976)', () => {
    expect(narrowAccess(CEILING, ['read', 'review'], 'key')['payload-mcp-tool']).toEqual({
      ...NO_TOOLS,
    })
  })

  it('is never offered with read, suggest or runs', () => {
    expect(narrowAccess(CEILING, ['read', 'suggest', 'runs'])['payload-mcp-tool']).toMatchObject({
      findReviewQueue: false,
      recordReview: false,
    })
  })
})

describe('setDraftPictures’ box', () => {
  it('is ticked by suggest alone, for a key as for a client', () => {
    expect(narrowAccess(CEILING, ['suggest'], 'key')['payload-mcp-tool']).toMatchObject({
      setDraftPictures: true,
    })
    expect(narrowAccess(CEILING, ['publish', 'review'], 'oauth')['payload-mcp-tool']).toMatchObject(
      { setDraftPictures: false },
    )
  })
})

describe('the domain’s operations, as the plugin names their tools', () => {
  it("names each operation a scope grants by the plugin's naming pattern for its tool", () => {
    for (const kind of ITEM_KINDS) {
      for (const operation of OPERATIONS) {
        const name = pluginToolName(operation, kind)
        expect(scopesGranting(name)).toEqual(
          SCOPES.filter((scope) => grantsOperation([scope], kind, operation)),
        )
      }
    }
  })

  it('ticks a collection’s box under the plugin’s camel-cased slug', () => {
    expect(Object.keys(narrowAccess(CEILING, ['suggest'])).sort()).toEqual([
      'agentRuns',
      'categories',
      'events',
      TOOL_ACCESS_KEY,
      'posts',
    ])
  })
})

describe('accessFromOptions', () => {
  const options = {
    collections: {
      events: { enabled: { find: true } },
      'agent-runs': { enabled: { find: true, create: true, update: true } },
      posts: { enabled: true },
    },
    mcp: { tools: [{ name: 'submitSuggestion' }, { name: 'record-review' }] },
  } as unknown as MCPPluginConfig

  it('is every box the options offer, under the names the plugin reads', () => {
    expect(accessFromOptions(options)).toEqual({
      events: { find: true },
      agentRuns: { find: true, create: true, update: true },
      posts: { find: true, create: true, update: true, delete: true },
      [TOOL_ACCESS_KEY]: { submitSuggestion: true, recordReview: true },
    })
  })

  it('offers nothing when the options name nothing', () => {
    expect(accessFromOptions({} as MCPPluginConfig)).toEqual({ [TOOL_ACCESS_KEY]: {} })
  })
})
