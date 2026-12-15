/**
 * The named scopes of the AI agent address (#1499): what a connected AI tool, signed in with
 * OAuth or a key, may reach. Pure rules, applied by `cms/scopes.ts`. A scope only narrows: the
 * result is always the overlap of what the scopes grant and what the key's own boxes or the
 * address's options offer, and the agent account's collection access decides the rest.
 */

/**
 * The scopes an admin can give a client. `suggest` includes the client's own run log, because its
 * two filing tools attach to a run, and `setDraftPictures`, which puts library pictures only on a
 * waiting draft that run filed (#2044). `publish` never lets filing publish (decision 0029): to an OAuth
 * client it offers the two tools that publish an item waiting for review, or take it back, on the owner's
 * word (#1659, `domain/publishOnRequest.ts`), and the one that puts approved library pictures on
 * such an item (#1671, `domain/pictures.ts`), and the one that drafts a revision of a live item
 * he names (#1488, `domain/revision.ts`). It offers no collection write. `runs` reads every
 * agent's run log, reports included, and writes nothing (#1698): for a trusted client, such as
 * the owner's own AI tool, to read what a scheduled run found from another session. Like
 * `publish`, a new client's record never holds it until an admin ticks it. `review` reads the
 * drafts waiting for review and records a separate reviewer's judgment of one (#2044, the use cases
 * of #2043), and nothing else, to an OAuth client only (`OAUTH_ONLY_TOOLS`, #1976); it is never
 * held with `suggest`, `publish` or `runs` (`REVIEW_EXCLUDES`).
 */
export const SCOPES = ['read', 'suggest', 'publish', 'runs', 'review'] as const
export type Scope = (typeof SCOPES)[number]

/** What each scope lets an AI agent do, in the words an admin reads in Admin and on the approval page. */
export const SCOPE_LABELS: Record<Scope, string> = {
  read: 'Read published events, posts and categories',
  suggest: 'Suggest drafts and items for us to review, and keep its own run log',
  publish: 'Publish or revise what the owner names',
  runs: 'Read every AI agent’s run log and reports, without changing them',
  review: 'Review drafts another AI agent suggested, for the site’s publisher',
}

/**
 * The scopes `review` is never held with (#2044): a reviewer that could also file, or publish,
 * would be judging its own work or skipping the review, and one that reads every run log would
 * learn who filed each draft, which the queue keeps from it. A record holding both is refused on
 * save (`cms/clientAccessFields.ts`), and a request holding both loses `review` (`separateScopes`).
 */
export const REVIEW_EXCLUDES: readonly Scope[] = ['suggest', 'publish', 'runs']

/** Why these scopes can't be held together, or null when they can. */
export function scopeConflict(scopes: readonly string[]): string | null {
  const clash = REVIEW_EXCLUDES.filter((scope) => scopes.includes(scope))
  if (!scopes.includes('review') || clash.length === 0) return null
  const last = clash.pop()
  const named = clash.length > 0 ? `${clash.join(', ')} or ${last}` : last
  return `Review can’t be held with ${named}: the reviewer must be a separate AI agent.`
}

/**
 * The scopes a request may use: these, less `review` when it is held with a scope it excludes, so a
 * record that got both past the save check fails closed (it keeps what it had before `review`).
 */
export const separateScopes = <Name extends string>(scopes: readonly Name[]): Name[] =>
  scopeConflict(scopes) === null ? [...scopes] : scopes.filter((scope) => scope !== 'review')

/**
 * How a credential signed in: OAuth, where a person signs in and approves the connection, or an
 * API key, which runs unattended with no one to ask (Local Scout's scheduled runs).
 */
export type Credential = 'oauth' | 'key'

/**
 * The tools offered only to an OAuth credential, whatever scopes an API key holds: the four that act
 * on the owner's word (#1659), because a key has no person behind each call, and the reviewer's two
 * (#1976), because the site's publisher counts a review only from an account whose every OAuth
 * client is on and holds `review`, and reads no key: a key that could record one would leave
 * reviews the publisher can't check. A key may still be saved with `publish` or `review`; it is
 * offered nothing of them.
 */
export const OAUTH_ONLY_TOOLS: readonly string[] = [
  'publishItem',
  'unpublishItem',
  'setPictures',
  'draftRevision',
  'findReviewQueue',
  'recordReview',
]

/** Whether a call names a tool this credential is never offered, so it is refused outright. */
export const callsRefusedTool = (toolNames: readonly string[], credential: Credential): boolean =>
  credential === 'key' && toolNames.some((name) => OAUTH_ONLY_TOOLS.includes(name))

/** The set a client gets when it asks for none, and the default of a new client's record. */
export const MINIMAL_SCOPES: readonly Scope[] = ['read']

type Op = 'find' | 'create' | 'update' | 'delete'
const OPS: readonly Op[] = ['find', 'create', 'update', 'delete']

/** Per scope: the plugin's collection boxes (camel-cased slugs) and its custom tools. */
const GRANTS: Record<
  Scope,
  { collections: Record<string, readonly Op[]>; tools: readonly string[] }
> = {
  read: {
    collections: { events: ['find'], posts: ['find'], categories: ['find'] },
    tools: [],
  },
  // `setDraftPictures` only on a waiting draft of the caller's own run (#2044)
  suggest: {
    collections: { agentRuns: ['find', 'create', 'update'] },
    tools: ['submitSuggestion', 'reportItem', 'setDraftPictures'],
  },
  // Never read by filing (decision 0029): only these tools, on the owner's word
  publish: {
    collections: {},
    tools: ['publishItem', 'unpublishItem', 'setPictures', 'draftRevision'],
  },
  // Read only: collection access lets it read every agent's runs (`cms/agentRuns.ts`)
  runs: { collections: { agentRuns: ['find'] }, tools: [] },
  // The separate reviewer's two tools over the review log (#2043, #2044); no collection box
  review: { collections: {}, tools: ['findReviewQueue', 'recordReview'] },
}

const COLLECTIONS = [...new Set(Object.values(GRANTS).flatMap((g) => Object.keys(g.collections)))]
const TOOLS = [...new Set(Object.values(GRANTS).flatMap((g) => g.tools))]
export const TOOL_ACCESS_KEY = 'payload-mcp-tool'

/** The plugin's name for a collection's tool: `find` and `agentRuns` make `findAgentRuns`. */
const collectionToolName = (op: Op, key: string) =>
  `${op}${key.charAt(0).toUpperCase()}${key.slice(1)}`

const isScope = (value: string): value is Scope => (SCOPES as readonly string[]).includes(value)
const inOrder = (values: readonly string[]) => SCOPES.filter((s) => values.includes(s))

/** The access boxes as the plugin reads them: a collection's operations, and the custom tools. */
export type Access = Record<string, Record<string, boolean>>

const ticked = (box: unknown, name: string): boolean =>
  typeof box === 'object' && box !== null && (box as Record<string, unknown>)[name] === true

/**
 * What a client may do: every box the ceiling ticks that one of the scopes grants, and nothing
 * else, with each box written out so no leftover setting decides anything. A scope this file does
 * not know grants nothing, and an API key never gets the tools that act on the owner's word.
 */
export function narrowAccess(
  ceiling: Record<string, unknown>,
  scopes: readonly string[],
  credential: Credential = 'key',
): Access {
  const held = SCOPES.filter((scope) => scopes.includes(scope))
  const access: Access = {}
  for (const key of COLLECTIONS) {
    access[key] = Object.fromEntries(
      OPS.map((op) => [
        op,
        ticked(ceiling[key], op) && held.some((s) => GRANTS[s].collections[key]?.includes(op)),
      ]),
    )
  }
  access[TOOL_ACCESS_KEY] = Object.fromEntries(
    TOOLS.map((tool) => [
      tool,
      ticked(ceiling[TOOL_ACCESS_KEY], tool) &&
        held.some((s) => GRANTS[s].tools.includes(tool)) &&
        !callsRefusedTool([tool], credential),
    ]),
  )
  return access
}

/** Every scope that offers a tool, in order; none for a tool no scope offers. */
export function scopesGranting(toolName: string): Scope[] {
  return SCOPES.filter((scope) => {
    const { collections, tools } = GRANTS[scope]
    return (
      tools.includes(toolName) ||
      Object.entries(collections).some(([key, ops]) =>
        ops.some((op) => collectionToolName(op, key) === toolName),
      )
    )
  })
}

/** The first scope that offers a tool, or null for a tool no scope offers. */
export const requiredScope = (toolName: string): Scope | null => scopesGranting(toolName)[0] ?? null

/** The scope a call needs that the client lacks (the first one), or null when it may go ahead. */
export function firstMissingScope(
  toolNames: readonly string[],
  held: readonly string[],
): Scope | null {
  for (const name of toolNames) {
    // A tool two scopes offer (`findAgentRuns`) needs either one
    const offeredBy = scopesGranting(name)
    if (offeredBy.length > 0 && !offeredBy.some((scope) => held.includes(scope))) {
      return offeredBy[0] ?? null
    }
  }
  return null
}

/** The scopes a client asks for, in order and once each; a name that is not ours refuses the request. */
export function parseRequestedScopes(
  raw: string | undefined,
): { ok: true; scopes: string[] } | { ok: false } {
  const asked = scopeList(raw)
  if (asked.length === 0) return { ok: true, scopes: [...MINIMAL_SCOPES] }
  return asked.every(isScope) ? { ok: true, scopes: inOrder(asked) } : { ok: false }
}

/** The names in a space-separated scope value (RFC 6749 section 3.3), as stored and as sent. */
export const scopeList = (value: string | null | undefined): string[] =>
  (value ?? '').split(' ').filter(Boolean)

/** What is granted: what was asked, if the client's record allows it. Never more than the record. */
export function grantFor(requested: readonly string[], allowed: readonly string[]): Scope[] {
  return SCOPES.filter((scope) => requested.includes(scope) && allowed.includes(scope))
}

/**
 * Whether the record covers every scope a request names, so it can be granted as it stands: the
 * library's scope check, and the approval checked again in case the record was narrowed since.
 */
export const recordAllows = (requested: readonly string[], allowed: readonly string[]): boolean =>
  requested.length > 0 && grantFor(requested, allowed).length === requested.length

/** What a token may do right now: only what its client's record still allows and the token was given. */
export const effectiveScopes = (record: readonly string[], token: readonly string[]): Scope[] =>
  grantFor(token, record)

/** Used scopes of a stored value: only names that are scopes, whatever else a record holds. */
export const scopesOf = (value: unknown): Scope[] =>
  Array.isArray(value) ? SCOPES.filter((scope) => value.includes(scope)) : []

/** The tools a JSON-RPC body calls (one request or a batch), so a call out of scope can be named. */
export function toolCallNames(body: unknown): string[] {
  const requests = Array.isArray(body) ? body : [body]
  return requests.flatMap((request) => {
    if (typeof request !== 'object' || request === null) return []
    const { method, params } = request as { method?: unknown; params?: { name?: unknown } }
    return method === 'tools/call' && typeof params?.name === 'string' ? [params.name] : []
  })
}

/** Whether an expiry has come. A date that cannot be read counts as past, never as no expiry. */
export function isExpired(expiresAt: Date | string | null | undefined, now: Date): boolean {
  if (expiresAt === null || expiresAt === undefined || expiresAt === '') return false
  const time = new Date(expiresAt).getTime()
  return Number.isNaN(time) || time <= now.getTime()
}

/** Whether a credential with these scopes reads every agent's runs, not only its own (#1698). */
export const readsEveryRun = (scopes: readonly string[]): boolean => scopes.includes('runs')
