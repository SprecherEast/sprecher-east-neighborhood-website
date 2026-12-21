import type { MCPAccessSettings } from '@payloadcms/plugin-mcp'
import { APIError, type PayloadRequest } from 'payload'

import { getServerSideURL } from '@/platform/lib/getURL'
import { toItemId } from '@/platform/payload/storedId'

import type { Caller } from '../domain/caller'
import { insufficientScopeChallenge } from '../domain/oauth/metadata'
import {
  callsRefusedTool,
  type Credential,
  firstMissingScope,
  type Scope,
  separateScopes,
  toolCallNames,
} from '../domain/scopes'
import { narrowAccess } from './pluginAccess'

/**
 * The scopes each MCP request's credential holds and how it signed in, set here once the
 * credential is checked and read by the tools that publish on the owner's word (#1659) and by the
 * run log (`runs`). Keyed by the request object itself, which the plugin hands on to the
 * tools, so nothing a caller sends can set or widen it, and it ends with the request.
 */
const held = new WeakMap<PayloadRequest, { scopes: readonly Scope[]; credential: Credential }>()

/** The scopes this request's credential holds; none when it did not pass `applyScopes`. */
export const scopesOfRequest = (req: PayloadRequest): readonly Scope[] =>
  held.get(req)?.scopes ?? []

/** How this request's credential signed in; null when it did not pass `applyScopes`. */
export const credentialOfRequest = (req: PayloadRequest): Credential | null =>
  held.get(req)?.credential ?? null

/**
 * Who is calling on this request (#1930): the account it acts as, with the scopes and the way in
 * the server recorded once the credential was checked (none on a save that did not come through
 * that check). `null` when no account is signed in on it. Built here, at the edge, from what the
 * server checked; nothing a tool argument says can set it.
 */
export const callerOfRequest = (req: PayloadRequest): Caller | null =>
  typeof req.user?.id === 'number'
    ? {
        id: toItemId(req.user.id),
        scopes: scopesOfRequest(req),
        credential: credentialOfRequest(req),
      }
    : null

/** The one answer to a call the credential may not make. */
export const notAllowed = () =>
  new APIError('This AI agent is not allowed to do that.', 403, null, true)

/**
 * Checked before any tool runs (`applyScopes`) and again by a tool itself, so it never runs
 * without its scope, whatever settings reach it.
 */
export function requireScope(req: PayloadRequest, scope: Scope) {
  if (!scopesOfRequest(req).includes(scope)) throw notAllowed()
}

/** The tools a request calls, read from a copy of its body so the plugin still gets the original. */
async function toolsCalledBy(req: PayloadRequest): Promise<string[]> {
  try {
    const copy = req.clone?.()
    return copy ? toolCallNames(await copy.json()) : []
  } catch {
    // Not a JSON body: the plugin answers it; the narrowed settings below still hold
    return []
  }
}

/**
 * Applies a client's scopes (#1499) to the settings the plugin will serve. Two layers: the
 * settings are rebuilt as the overlap of the scopes and the key's own boxes or the address's
 * options, so a tool outside the scopes is never offered or run; and a call to a tool the scopes
 * do not cover is answered `403` with `insufficient_scope` naming the scope it needs (RFC 6750,
 * MCP scope challenge), instead of the plugin's plain "unknown tool". An API key's call to a tool
 * that acts on the owner's word is refused whatever its scopes (#1659). A credential holding
 * `review` with `suggest`, `publish` or `runs` is served without `review` (#2044).
 */
export async function applyScopes(
  req: PayloadRequest,
  settings: MCPAccessSettings,
  given: readonly Scope[],
  credential: Credential,
): Promise<MCPAccessSettings> {
  // `review` held with a scope it excludes is dropped here, before anything reads the scopes (#2044)
  const scopes = separateScopes(given)
  const called = await toolsCalledBy(req)
  // No scope would change this answer, so it carries no scope challenge
  if (callsRefusedTool(called, credential)) throw notAllowed()
  const missing = firstMissingScope(called, scopes)
  if (missing) {
    const headers = new Headers(req.responseHeaders)
    headers.set('WWW-Authenticate', insufficientScopeChallenge(getServerSideURL(), missing))
    req.responseHeaders = headers
    throw notAllowed()
  }
  held.set(req, { scopes: [...scopes], credential })
  return {
    id: settings.id,
    user: settings.user,
    ...narrowAccess(settings as Record<string, unknown>, scopes, credential),
  } as MCPAccessSettings
}
