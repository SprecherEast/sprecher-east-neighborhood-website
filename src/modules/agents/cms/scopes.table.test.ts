import type { MCPAccessSettings } from '@payloadcms/plugin-mcp'
import type { PayloadRequest } from 'payload'
import { describe, expect, it } from 'vitest'

import {
  type Credential,
  requiredScope,
  type Scope,
  SCOPES,
  scopesGranting,
} from '../domain/scopes'
import { applyScopes, credentialOfRequest, scopesOfRequest } from './scopes'

/**
 * The whole table of what the scopes allow (#1937), written on `main`'s behavior before the
 * scopes were put in the area's own words, and kept unchanged after: every set of scopes, for
 * each way a credential signs in, against every tool and every collection operation the plugin
 * could name. It runs through `applyScopes`, the one door every MCP request goes through, so it
 * reads what a client is offered and how each call is answered, not how the rules are written.
 * The answers are in `__snapshots__/scopesTable.txt`; a change there is a change in what a
 * credential may do.
 */

const every = { find: true, create: true, update: true, delete: true }
const CUSTOM_TOOLS = [
  'submitSuggestion',
  'reportItem',
  'setDraftPictures',
  'findFollowUps',
  'saveFollowUps',
  'publishItem',
  'unpublishItem',
  'setPictures',
  'draftRevision',
  'findReviewQueue',
  'recordReview',
]

/**
 * Every box the plugin's options or a key could tick, plus a collection and a tool no scope
 * names, which must never be offered.
 */
const CEILING = {
  events: every,
  posts: every,
  categories: every,
  agentRuns: every,
  users: every,
  'payload-mcp-tool': Object.fromEntries([...CUSTOM_TOOLS, 'otherTool'].map((t) => [t, true])),
}

const OPS = ['find', 'create', 'update', 'delete']
const COLLECTION_TOOLS = ['Events', 'Posts', 'Categories', 'AgentRuns', 'Users'].flatMap((name) =>
  OPS.map((op) => `${op}${name}`),
)
const TOOLS = [...COLLECTION_TOOLS, ...CUSTOM_TOOLS, 'otherTool']
const CREDENTIALS: Credential[] = ['oauth', 'key']

/** Every set of scopes, from none to all, in the scopes' own order. */
const SETS: Scope[][] = Array.from({ length: 2 ** SCOPES.length }, (_, mask) =>
  SCOPES.filter((_, i) => (mask >> i) & 1),
)

const requestFor = (body: unknown) =>
  ({
    clone: () => ({ json: async () => body }),
    responseHeaders: undefined,
  }) as unknown as PayloadRequest

const settingsWith = (ceiling: Record<string, unknown>) =>
  ({ id: 'row', user: { id: 7 }, ...ceiling }) as unknown as MCPAccessSettings

/**
 * How one call is answered: past the scope check (`passes`; the plugin then runs it, or answers a
 * tool it was not offered as unknown), refused outright, or refused naming the scope it needs.
 */
async function answer(scopes: Scope[], credential: Credential, tool: string): Promise<string> {
  const req = requestFor({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool } })
  try {
    await applyScopes(req, settingsWith(CEILING), scopes, credential)
    return 'passes'
  } catch (error) {
    const { status, message } = error as { status?: number; message?: string }
    const challenge = req.responseHeaders?.get('WWW-Authenticate') ?? ''
    const needed = /error="insufficient_scope", scope="([a-z]+)"/.exec(challenge)?.[1]
    if (status !== 403 || message !== 'This AI agent is not allowed to do that.') {
      return `error ${status} ${message}`
    }
    return needed ? `needs ${needed}` : challenge ? `403 with ${challenge}` : 'refused'
  }
}

/** What a request that calls no tool is served: the boxes ticked, and the scopes it holds. */
async function offered(scopes: Scope[], credential: Credential, ceiling: Record<string, unknown>) {
  const req = requestFor({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
  const settings = (await applyScopes(req, settingsWith(ceiling), scopes, credential)) as Record<
    string,
    unknown
  >
  return { settings, held: scopesOfRequest(req), credential: credentialOfRequest(req) }
}

const ticked = (settings: Record<string, unknown>) =>
  Object.entries(settings)
    .filter(([key]) => key !== 'id' && key !== 'user')
    .flatMap(([key, boxes]) =>
      Object.entries(boxes as Record<string, boolean>)
        .filter(([, on]) => on)
        .map(([name]) => (key === 'payload-mcp-tool' ? name : `${key}.${name}`)),
    )
    .sort()

/** The boxes written out, ticked or not, so no leftover setting decides anything. */
const written = (settings: Record<string, unknown>) =>
  Object.entries(settings)
    .filter(([key]) => key !== 'id' && key !== 'user')
    .map(([key, boxes]) => `${key}: ${Object.keys(boxes as object).join(' ')}`)
    .sort()

async function table(): Promise<string> {
  const lines = [
    '# What each set of scopes allows, through applyScopes (#1937)',
    '# offered: the boxes served; passes: past the scope check (a tool not offered is unknown)',
    '',
  ]
  lines.push('## The scopes that offer each tool (scopesGranting; requiredScope is the first)')
  for (const tool of TOOLS) {
    const by = scopesGranting(tool)
    expect(requiredScope(tool)).toBe(by[0] ?? null)
    lines.push(`${tool}: ${by.join(' ') || '-'}`)
  }
  const { settings } = await offered([...SCOPES], 'oauth', CEILING)
  lines.push('', '## The boxes every answer writes out', ...written(settings))
  for (const credential of CREDENTIALS) {
    for (const scopes of SETS) {
      const served = await offered(scopes, credential, CEILING)
      const calls = new Map<string, string[]>()
      for (const tool of TOOLS) {
        const result = await answer(scopes, credential, tool)
        calls.set(result, [...(calls.get(result) ?? []), tool])
      }
      lines.push('', `[${credential}] ${scopes.join(' ') || '(none)'}`)
      lines.push(`  held: ${served.held.join(' ') || '-'}`)
      lines.push(`  offered: ${ticked(served.settings).join(' ') || '-'}`)
      for (const [result, tools] of [...calls].sort(([a], [b]) => a.localeCompare(b))) {
        lines.push(`  ${result}: ${tools.join(' ')}`)
      }
    }
  }
  return `${lines.join('\n')}\n`
}

describe('the table of every scope, credential, tool and collection operation', () => {
  it('gives the same answers as before the scopes were put in the area’s words', async () => {
    await expect(await table()).toMatchFileSnapshot('./__snapshots__/scopesTable.txt')
  })

  it('writes every box out for every set, the same boxes each time', async () => {
    const { settings: all } = await offered([...SCOPES], 'oauth', CEILING)
    for (const credential of CREDENTIALS) {
      for (const scopes of SETS) {
        const { settings, credential: kind } = await offered(scopes, credential, CEILING)
        expect(written(settings)).toEqual(written(all))
        expect(kind).toBe(credential)
        expect({ id: settings.id, user: settings.user }).toEqual({ id: 'row', user: { id: 7 } })
        for (const [key, boxes] of Object.entries(settings)) {
          if (key === 'id' || key === 'user') continue
          expect(Object.values(boxes as object).every((on) => typeof on === 'boolean')).toBe(true)
        }
      }
    }
  })

  it('offers nothing over an empty ceiling, whatever the scopes (a scope only narrows)', async () => {
    for (const credential of CREDENTIALS) {
      for (const scopes of SETS) {
        const { settings } = await offered(scopes, credential, {})
        expect(ticked(settings)).toEqual([])
      }
    }
  })
})
