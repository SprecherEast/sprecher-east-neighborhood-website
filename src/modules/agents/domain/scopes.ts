import { AGENT_RUNS } from './runs'

/**
 * The named scopes of the AI agent address (#1499): what a connected AI tool, signed in with
 * OAuth or a key, may reach, in the area's own words (#1937). Pure rules, applied by
 * `cms/scopes.ts`; `cms/pluginAccess.ts` turns them into the MCP plugin's boxes. A scope only
 * narrows: the result is always the overlap of what the scopes grant and what the key's own boxes
 * or the address's options offer, and the agent account's collection access decides the rest.
 */

/**
 * The scopes an admin can give a client. `suggest` includes the client's own run log, because its
 * two filing tools attach to a run, and `setDraftPictures`, which puts library pictures only on a
 * waiting draft that run filed (#2044), and the follow-ups list, which says what on the site needs
 * another look and changes none of it (#2284). `publish` never lets filing publish (decision 0029): to an OAuth
 * client it offers the two tools that publish an item waiting for review, or take it back, on the owner's
 * word or standing permission (decision 0032; #1659, `domain/publishOnRequest.ts`), and the one that puts approved library pictures on
 * such an item (#1671, `domain/pictures.ts`), and the one that drafts a revision of a live item
 * (#1488, `domain/revision.ts`). It offers no collection write. `runs` reads every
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
  suggest:
    'Suggest drafts and items for us to review, and keep its own run log and the follow-ups list',
  publish: 'Publish, take back or revise items on the owner’s word or standing permission',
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

/** What a credential may do to a kind of item. */
export const OPERATIONS = ['find', 'create', 'update', 'delete'] as const
export type Operation = (typeof OPERATIONS)[number]

/** The kinds of item a scope can reach, by the area's names for them. */
export type ItemKind = 'events' | 'posts' | 'categories' | typeof AGENT_RUNS

/**
 * One thing a scope lets an AI tool do to a kind of item, with the name of the tool that does it,
 * as an AI tool sees it at this address (the names are published words, like the area's own
 * tools'; `cms/pluginAccess.test.ts` checks each is the one the plugin gives that operation).
 */
type ItemGrant = { kind: ItemKind; operation: Operation; tool: string }

/** May find published content of these kinds. */
const FIND_PUBLISHED: readonly ItemGrant[] = [
  { kind: 'events', operation: 'find', tool: 'findEvents' },
  { kind: 'posts', operation: 'find', tool: 'findPosts' },
  { kind: 'categories', operation: 'find', tool: 'findCategories' },
]

/** Keeps its own run log: finds its runs, starts one and updates it, and never deletes one. */
const OWN_RUN_LOG: readonly ItemGrant[] = [
  { kind: AGENT_RUNS, operation: 'find', tool: 'findAgentRuns' },
  { kind: AGENT_RUNS, operation: 'create', tool: 'createAgentRuns' },
  { kind: AGENT_RUNS, operation: 'update', tool: 'updateAgentRuns' },
]

/** Reads every run: the run log's find, which `cms/agentRuns.ts` widens to every agent's runs. */
const READ_EVERY_RUN = OWN_RUN_LOG.filter((grant) => grant.operation === 'find')

/** What each scope grants: what it may do to kinds of item, and the area's own tools it offers. */
const GRANTS: Record<Scope, { items: readonly ItemGrant[]; tools: readonly string[] }> = {
  read: { items: FIND_PUBLISHED, tools: [] },
  // Files suggestions and reports, pictures only on a waiting draft of its own run (#2044), and
  // keeps the follow-ups list (#2284)
  suggest: {
    items: OWN_RUN_LOG,
    tools: ['submitSuggestion', 'reportItem', 'setDraftPictures', 'findFollowUps', 'saveFollowUps'],
  },
  // Never read by filing (decision 0029): only these tools, on the owner's word
  publish: { items: [], tools: ['publishItem', 'unpublishItem', 'setPictures', 'draftRevision'] },
  runs: { items: READ_EVERY_RUN, tools: [] },
  // The separate reviewer's two tools over the review log (#2043, #2044), and no item
  review: { items: [], tools: ['findReviewQueue', 'recordReview'] },
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)]

/** Every kind of item some scope reaches, in the order the scopes name them. */
export const ITEM_KINDS: readonly ItemKind[] = unique(
  SCOPES.flatMap((scope) => GRANTS[scope].items.map((grant) => grant.kind)),
)

/** Every tool of the area's own that some scope offers, in the order the scopes name them. */
export const AREA_TOOLS: readonly string[] = unique(SCOPES.flatMap((scope) => GRANTS[scope].tools))

const isScope = (value: string): value is Scope => (SCOPES as readonly string[]).includes(value)
const inOrder = (values: readonly string[]) => SCOPES.filter((s) => values.includes(s))

/**
 * Whether these scopes let a credential do this to a kind of item. A name that is no scope grants
 * nothing.
 */
export const grantsOperation = (
  scopes: readonly string[],
  kind: ItemKind,
  operation: Operation,
): boolean =>
  inOrder(scopes).some((scope) =>
    GRANTS[scope].items.some((grant) => grant.kind === kind && grant.operation === operation),
  )

/**
 * Whether these scopes offer one of the area's own tools. Only the scopes: an API key is still
 * never offered the tools in `OAUTH_ONLY_TOOLS` (`callsRefusedTool`).
 */
export const grantsTool = (scopes: readonly string[], tool: string): boolean =>
  inOrder(scopes).some((scope) => GRANTS[scope].tools.includes(tool))

/** Whether a scope offers a tool, by the name an AI tool calls it. */
const offers = (scope: Scope, toolName: string): boolean =>
  GRANTS[scope].tools.includes(toolName) ||
  GRANTS[scope].items.some((grant) => grant.tool === toolName)

/** Every scope that offers a tool, in order; none for a tool no scope offers. */
export function scopesGranting(toolName: string): Scope[] {
  return SCOPES.filter((scope) => offers(scope, toolName))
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
