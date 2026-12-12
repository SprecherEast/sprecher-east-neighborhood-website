import { REST_POST } from '@payloadcms/next/routes'
import type { Payload, SanitizedConfig, TypedUser } from 'payload'

import type { PayloadMcpApiKey } from '@/payload-types'

/**
 * Runs the moment the handler hands back its answer, before the body is read: that is when Next
 * applies the page refreshes a route handler asked for, and any asked for later are lost (#1853).
 */
type OnAnswer = () => void

/**
 * Sends MCP JSON-RPC requests to Payload's `/api/mcp` with an API key or an OAuth access token (or
 * none, with `null`), as an agent runtime does,
 * through the same REST handler the site's `/api` route uses (#336).
 */
export function mcpClient(config: SanitizedConfig) {
  let requestId = 0

  async function call(
    method: string,
    params: Record<string, unknown>,
    key: string | null,
    scheme = 'Bearer',
    onAnswer?: OnAnswer,
  ) {
    const request = new Request('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: {
        ...(key === null ? {} : { Authorization: `${scheme} ${key}` }),
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }),
    })
    const response = await REST_POST(Promise.resolve(config))(request, {
      params: Promise.resolve({ slug: ['mcp'] }),
    })
    onAnswer?.()
    const raw = await response.text()
    // Streamable HTTP may answer as one server-sent event
    const json = raw.startsWith('event:') ? raw.slice(raw.indexOf('data:') + 5) : raw
    return {
      status: response.status,
      headers: response.headers,
      body: raw ? JSON.parse(json) : null,
    }
  }

  /** Calls a tool and answers the text it returned, and whether the server marked it an error. */
  async function tool(
    name: string,
    args: Record<string, unknown>,
    key: string,
    onAnswer?: OnAnswer,
  ) {
    const { body } = await call('tools/call', { name, arguments: args }, key, 'Bearer', onAnswer)
    const result = body?.result
    const text = String(result?.content?.[0]?.text ?? JSON.stringify(body))
    return { text, isError: Boolean(result?.isError ?? body?.error) }
  }

  /** The tools a credential is offered: the answer's status, and the sorted names. */
  async function tools(key: string) {
    const { status, body } = await call('tools/list', {}, key)
    const names = (body?.result?.tools ?? []).map((t: { name: string }) => t.name) as string[]
    return { status, tools: names.sort() }
  }

  return { call, tool, tools }
}

/** Every tool the plugin offers, checked on a key, so only collection access can refuse. */
const ALL_TOOLS = {
  events: { find: true },
  posts: { find: true },
  categories: { find: true },
  agentRuns: { find: true, create: true, update: true },
}

/** An MCP API key for `owner`, created by `admin` in Admin. */
export const createMcpKey = (
  payload: Payload,
  admin: TypedUser,
  owner: number,
  apiKey: string,
  extra: { scopes?: PayloadMcpApiKey['scopes']; expiresAt?: string } = {},
) =>
  payload.create({
    collection: 'payload-mcp-api-keys',
    data: {
      user: owner,
      label: 'Test',
      enableAPIKey: true,
      apiKey,
      ...ALL_TOOLS,
      // Every scope, as a key had before scopes existed. `platform/` cannot import the agents
      // module's `SCOPES`, so the list is named here; callers that need another set pass `scopes`
      scopes: ['read', 'suggest'],
      ...extra,
    },
    user: admin,
    overrideAccess: false,
  })
