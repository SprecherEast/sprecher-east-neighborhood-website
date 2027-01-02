import type {
  Audience,
  BodyProblems,
  CategoryStore,
  ItemId,
  PublishedItems,
  ReviewDesk,
  StoreAnswer,
  SuggestedEvent,
  SuggestedPost,
  SuggestionIntake,
  Viewer,
} from '@/platform/lib'

import type { Caller } from './caller'
import type { ConsentRequest } from './oauth/consent'
import type { Credential, Grantee, NewCredential, OAuthClient } from './oauth/types'
import type { FollowUpStore } from './followUpPorts'
import type { LinkLanding } from './linkLanding'
import type { ReviewJudgment, ReviewStatus } from './review'
import type { ReviewDesks } from './reviewDesks'
import type {
  ApprovedPictures,
  ReviewDecisions,
  ReviewerClients,
  SiteDocuments,
} from './publisherPorts'
import type { Scope } from './scopes'
import type { KeeperMark, PublishedType, StoredRun } from './runRetention'
import type { REVIEW_FLAGS, ReviewItemKind, SUGGESTION_COLLECTIONS } from './suggestion'

/*
 * The sign-in's storage ports (decision 0026 §3.2, #1924): what the OAuth sign-in asks of the
 * store that keeps registered AI tools, their codes and tokens, and of the accounts they act as, in
 * this area's own words. The OAuth library runs the protocol; these stores keep what it
 * remembers, and three of the rules the library leaves to its model rest on them: a code or
 * refresh token is spent by exactly one request (`spend`), a spent one used again ends its family
 * (`endFamily`, `isFamilyEnded`), and a token's client is read as it is now (`findBySecret`).
 *
 * Secrets: a store takes a secret only to derive what it keeps from it (an HMAC with the site's
 * secret, on Payload) and never keeps or hands back the secret itself; the core never hashes.
 * Ids are the kernel's opaque `ItemId`: the core only hands back an id a store gave, and a store
 * treats an id it never gave as naming nothing. The contract (`testing/oauthStoreContract.ts`)
 * holds every store to this; the time of a change is the caller's (`at`), never the store's clock.
 */

/** The AI tools an admin registered. */
export type ClientRegistry = {
  /**
   * The tool registered under this public id, or `null` when none is. A client that is switched
   * off or past its expiry comes back as stored: the rules judge it (`clientIsOn`).
   */
  findClient(clientId: string): Promise<OAuthClient | null>
}

/** Codes, access tokens and refresh tokens, each a credential of one family (one approval). */
export type CredentialStore = {
  /** Stores a new credential under what it derives from `credential.secret`, never the secret. */
  save(credential: NewCredential): Promise<void>

  /** The credential stored for this secret, with its client as it is now; `null` for any other secret. */
  findBySecret(secret: string): Promise<Credential | null>

  /**
   * Marks a code or refresh token spent at `at`, and says whether this call was the one that did:
   * of any number of calls on one credential, at once or not, exactly one answers `true`. An id the
   * store never gave spends nothing.
   */
  spend(id: ItemId, at: Date): Promise<boolean>

  /**
   * Ends every credential of the family stored so far, at `at`, in one step no other save can slip
   * between: a credential saved before it is ended by it, and one saved after it finds the family
   * ended (`isFamilyEnded`). A credential already ended keeps the moment it first ended.
   */
  endFamily(family: string, at: Date): Promise<void>

  /** Whether any credential of the family has been ended, which ends every one it holds or will hold. */
  isFamilyEnded(family: string): Promise<boolean>

  /**
   * Ends, at `at`, every credential of a client or of a family that has not ended yet; one that has
   * keeps the moment it first ended. For an admin's change in Admin (a client moved to another agent
   * account, a token revoked), so the store's own rules for a change of a credential apply to each.
   * Not one step, as `endFamily` is: the sign-in ends a replayed family with that one, never this.
   */
  revokeUnrevoked(which: RevokedTogether, at: Date): Promise<void>

  /** Deletes every credential of a client, which is about to be deleted itself. */
  deleteAllOfClient(clientRecord: ItemId): Promise<void>
}

/** Whose credentials an admin's change ends: a client's, by its record's id, or a family's. */
export type RevokedTogether = { clientRecord: ItemId } | { family: string }

/** The part of the credential store an admin's change in Admin reaches (#1936). */
export type CredentialRevocations = Pick<CredentialStore, 'revokeUnrevoked' | 'deleteAllOfClient'>

/** The public ids of the AI tools an admin registers. */
export type ClientIds = {
  /** A new id no other client has, which nobody could guess. */
  newClientId(): string
}

/**
 * The answer to an access token: whose it is and what it may do now, or a plain no. A no carries no
 * reason, so nothing that hears it can tell the caller which check failed.
 */
export type AccessTokenAnswer =
  | {
      ok: true
      /** The record of the client the token was given to */
      clientRecord: ItemId
      /** The agent account it acts as */
      agentId: ItemId
      scopes: Scope[]
    }
  | { ok: false }

/** The check on every MCP call with an access token (#1936), bound to one request by `cms.ts`. */
export type AccessTokenFlows = {
  /** Whether `token` may be used now at the MCP address `resource`. A failed read throws. */
  checkAccessToken(token: string, resource: string): Promise<AccessTokenAnswer>
}

/**
 * The accounts a client acts as, answered from the reader Accounts supplies (`agentAccountsOf` in
 * `agentAccounts.ts`, #1929): this area reads no account itself.
 */
export type AgentAccounts = {
  /** Whether this account still exists and is an agent: a changed role ends its tokens. */
  isAgent(id: ItemId): Promise<boolean>

  /**
   * The account's display name, for the approval page to say which agent a tool acts as: never its
   * email address, and `null` when it has none or no account has this id.
   */
  displayName(id: ItemId): Promise<string | null>
}

/** The two stores the sign-in reads and writes. */
export type OAuthStores = {
  clients: ClientRegistry
  credentials: CredentialStore
}

/** What the authorization server runs on: the stores, and the accounts the clients act as. */
export type AuthorizationStores = OAuthStores & { accounts: AgentAccounts }

/**
 * The tickets the approval page carries to its buttons (CSRF defence, #1501): one signs the admin
 * and exactly the request shown, and expires. The signing and its secret are the adapter's, so no
 * use case holds the site secret (#1925).
 */
export type ConsentTickets = {
  /** A ticket for this admin and this request, issued at `now`. */
  issue(request: ConsentRequest, adminId: ItemId, now: Date): string
  /** Whether `ticket` was issued for exactly this admin and request, and is unexpired at `now`. */
  accepts(ticket: string, request: ConsentRequest, adminId: ItemId, now: Date): boolean
}

/**
 * Who is signed in on a request to the approval page, from its headers, or `null` for nobody. Only
 * an account counts, never an API key or token sent as a header, and a request from another site
 * signs nobody in, whatever the session cookie says.
 */
export type Viewers = {
  viewerOf(headers: Headers): Promise<Viewer | null>
}

/** What the authorization server issued for a grant: never stored by the core, only answered. */
export type IssuedTokens = {
  accessToken: string
  /** When the access token stops working, as the server set it; `null` when it set none */
  accessExpiresAt: Date | null
  /** A new refresh token, when the grant gave one */
  refreshToken?: string
  scope: string[]
}

/**
 * A code for an approved request: the code, or the standard OAuth error name the server refused it
 * with (one of `OAUTH_ERROR_NAMES`), and `server_error` for anything else. Never the server's own
 * message, which can name internals.
 */
export type CodeIssued = { ok: true; code: string } | { ok: false; error: string }

/**
 * A grant traded for tokens: the tokens; a refusal with its HTTP status and standard OAuth error
 * name (one of `OAUTH_ERROR_NAMES`); or, for anything unexpected, only the class name of what
 * failed (`failure`), for the log and never for the client.
 */
export type Exchanged =
  | { ok: true; tokens: IssuedTokens }
  | { ok: false; status: number; error: string }
  | { ok: false; failure: string }

/**
 * The OAuth protocol engine (decision 0026 §3.2, the authorization-server row, #1926), in the
 * sign-in's own words: issue a code for a request an admin approved, and trade a code or refresh
 * token for tokens. It checks the request as the protocol requires (PKCE S256, the state, the
 * redirect address, the client), spends a code or refresh token once and ends a replayed family,
 * through the stores above. The core decides who may approve and what may be asked; the engine
 * only runs the protocol.
 */
export type AuthorizationServer = {
  /** A code bound to the request's PKCE challenge, redirect address and resource, for `grantee`. */
  issueCode(request: ConsentRequest, grantee: Grantee): Promise<CodeIssued>
  /**
   * Trades the token request's form (each field sent once; a field may be named with no value) for
   * tokens.
   */
  exchange(form: Readonly<Record<string, string | undefined>>): Promise<Exchanged>
}

/*
 * The run log (decision 0026 §3.2, #1930): each agent's runs, and the items it reports on them for
 * staff. An agent attaches suggestions and reports only to a run it owns, whatever it may read, and
 * names a run an item was reviewed from only when the rule allows it (`domain/sourceRun.ts`).
 * Ids are the kernel's opaque `ItemId`; the contract (`testing/runLogContract.ts`) holds every store
 * to this.
 */

/** A run as the tools attach to it: its stored id and the id its agent gave it. */
export type OwnRun = { id: ItemId; runId: string }

/** An item an agent reports for staff, on one of its runs: what `reportItem` takes. */
export type NewReport = {
  kind: ReviewItemKind
  targetCollection?: (typeof SUGGESTION_COLLECTIONS)[number] | null
  /** The item reported on, in `targetCollection`. */
  targetId?: ItemId | null
  externalId?: string | null
  summary: string
  evidence: { url: string; says: string; retrievedAt: string }[]
  flags: (typeof REVIEW_FLAGS)[number][]
  /** Null only for a rejected-invalid report whose item had no source link. */
  sourceUrl: string | null
}

/** An item a run's report pointed at: the run, the kind of item and the item's id. */
export type ReportTarget = { runId: string; kind: string; item: ItemId }

/**
 * The run log of one request. A store answers as the calling agent where it reads or writes for it
 * (`findOwnRun`, `addReport`: the agent's own access applies too, a second lock), and past access
 * where the rules need what the caller may not see (`ownerOf`, `ownsRunRecord`), of which only the
 * owner is ever used. Its upkeep (#1698, #1931: the keeper marks and the 90-day cleanup, which run
 * as the server, for no agent) reads and writes past access too, and only the run log's own runs
 * and reports. A store treats an id it never gave as naming nothing, and never deletes on one.
 */
export type RunLog = {
  /** The run with this run id that `owner` owns, or `null`: another agent's run is never found. */
  findOwnRun(runId: string, owner: ItemId): Promise<OwnRun | null>
  /**
   * The owner of the run with this run id, read past access: `null` when the run has none, and
   * `undefined` when no run has this id.
   */
  ownerOf(runId: string): Promise<ItemId | null | undefined>
  /** Whether the run stored under `run` is owned by `owner`, read past access. */
  ownsRunRecord(run: ItemId, owner: ItemId): Promise<boolean>
  /** Adds one report under `run`, written as the caller: two at once both land. Its id. */
  addReport(run: ItemId, report: NewReport): Promise<ItemId>
  /** The runs with these run ids or these stored ids; none when neither is given. */
  runsNamed(which: RunsNamed): Promise<StoredRun[]>
  /** Every stored run: the hourly check of every keeper mark. */
  everyRun(): Promise<StoredRun[]>
  /** The runs the site stored before `cutoff` (an ISO date): the only ones the rule could delete. */
  runsStoredBefore(cutoff: string): Promise<StoredRun[]>
  /** The keeper mark stored on each of these runs, by id; a run that is not stored has none. */
  marksOf(ids: readonly ItemId[]): Promise<Map<ItemId, KeeperMark>>
  /** Stores a run's keeper mark, as the server: no API write reaches it. A run it doesn't store gets none. */
  setMark(id: ItemId, mark: KeeperMark): Promise<void>
  /** The items these runs' reports pointed at; a report that points at nothing is left out. */
  reportTargets(runs: readonly StoredRun[]): Promise<ReportTarget[]>
  /** The stored ids of the runs whose reports point at this item. */
  runsReportingOn(kind: string, item: ItemId): Promise<ItemId[]>
  /**
   * The last read before deleting, as stored at this moment: of these runs, the ones still stored
   * before `cutoff`, at or after `since` (when links began being recorded), and not marked keepers.
   */
  stillDeletable(ids: readonly ItemId[], cutoff: string, since: string): Promise<ItemId[]>
  /** Deletes exactly these runs, their reports first (a report can't outlive its run): how many runs went. */
  deleteWithReports(ids: readonly ItemId[]): Promise<number>
  /**
   * When this site began recording what runs lead to (as an ISO date), or `null` when that can't be
   * read: then nothing may be deleted, since nothing can show what an older run led to.
   */
  linksRecordedSince(): Promise<string | null>
}

/** Which runs `runsNamed` reads: by the run ids their agents gave, by stored id, or both. */
export type RunsNamed = { runIds?: readonly string[]; ids?: readonly ItemId[] }

/**
 * What is published now, by the kind of item the run log reads (`PUBLISHED_TYPES`): each area's
 * published reads from its suggestion contract, and nothing else of it (#1874). A wider object
 * can't widen what is read, since the run log reads only the kinds it lists.
 */
export type PublishedReads = { readonly [Type in PublishedType]: PublishedItems }

/** The runs an event or post names: the run that suggested it and the run it was reviewed from. */
export type RunLinks = { agentRunId?: string | null; sourceRunId?: string | null }

/** An event or post that was just saved or deleted, as the keeper refresh reads it. */
export type ChangedItem = RunLinks & {
  kind: string
  id: ItemId
  title: string
  /** Whether this version of it is published. */
  published: boolean
}

/**
 * The run log's upkeep (decision 0026 §3.2, #1698, #1931): what its hooks and its hourly task ask
 * of the core, bound by `cms.ts` to one request's run log and the areas' published reads. The keeper
 * mark is set from the rule and never cleared; the cleanup deletes only what the rule lets go,
 * checked again just before it deletes. Each answers how many runs it changed or deleted.
 */
export type RunUpkeep = {
  /** Puts right the mark of the runs with these run ids or stored ids. */
  refreshKeepers(which: RunsNamed): Promise<number>
  /** Checks every run's mark: the hourly pass. */
  refreshEveryKeeper(): Promise<number>
  /**
   * After an event or post was saved or deleted: the runs it names now or named before
   * (`previous`), or whose reports point at it, may gain their mark. A published item deleted just
   * now still counts as published.
   */
  refreshAfterItem(
    item: ChangedItem,
    how?: { previous?: RunLinks | null; deleted?: boolean },
  ): Promise<number>
  /** Deletes the runs the retention rule lets go at `now` (milliseconds), with their reports. */
  deleteExpiredRuns(now: number): Promise<number>
}

/** A report that landed: the run it is on and its own id. */
export type Reported = { status: 'reported'; runId: string; id: ItemId }

/**
 * What the tools and hooks ask of the core (decision 0026 §3.2, the owner's decision of 2026-12-12
 * on #1809), bound to one request's stores by `cms.ts`: the run log's flows for now (#1930). Each
 * takes the caller the edge checked, `null` when the request has none; "not found" is the caller's
 * own answer, whether the run is missing or another agent's.
 */
export type AgentFlows = {
  /** The caller's own run with this run id. */
  requireOwnRun(caller: Caller | null, runId: string): Promise<OwnRun | 'not-found'>
  /** Adds a report on the caller's own run `runId`. */
  reportItem(
    caller: Caller | null,
    report: NewReport & { runId: string },
  ): Promise<Reported | 'not-found'>
  /** Whether the caller may report on the run stored under `run`: only when it owns it. */
  mayReportOn(caller: Caller, run: ItemId): Promise<boolean>
}

/*
 * Filing a suggestion (decision 0026 §3.2, #1933): what `submitSuggestion` asks of the stores of
 * one request, in this area's words. New items go in through the intake of the area that owns them
 * (the suggestion contract, #1872), categories are read through the categorized trait's store
 * (decision 0026 §1.7), and the publish rule's site-wide settings through their own small port.
 */

/** The publish rule's site-wide side (#1502): the switch, and the category slugs it may publish under. */
export type PublishRuleSettings = { switchOn: boolean; categories: string[] }

/** Reads the publish rule's settings as they are now; anything unreadable is "off, no categories". */
export type PublishRuleSettingsStore = { read(): Promise<PublishRuleSettings> }

/** The ways in for new items of one request, by the collection an agent names: only the intakes. */
export type IntakesByCollection = {
  posts: SuggestionIntake<SuggestedPost>
  events: SuggestionIntake<SuggestedEvent>
}

/** What an agent suggests, as the tool's checked arguments give it (`submitSuggestionInput`). */
export type SuggestionRequest = {
  collection: (typeof SUGGESTION_COLLECTIONS)[number]
  title: string
  bodyMarkdown: string
  summary: string
  /** Category slugs, most specific first. */
  categories: readonly string[]
  startsAt?: string | null
  endsAt?: string | null
  allDay?: boolean | null
  venue?: string | null
  address?: string | null
  /** Posts only (#1817): the last day, `YYYY-MM-DD`, the post is current news. */
  activeUntil?: string | null
  sourceName: string
  sourceUrl: string
  externalId: string
  contentHash: string
  audience: readonly Audience[]
  /** The caller's own run. */
  runId: string
  /** The run the item was reviewed from, checked before it is recorded. */
  sourceRunId?: string | null
  /** The caller's judgment, as sent: the publish rule reads it and trusts nothing of its shape. */
  judgment?: unknown
}

/** A suggestion filed: stored (published or held), or the id of the same item stored already. */
export type Submitted =
  { status: 'created'; id: ItemId; published: boolean } | { status: 'duplicate'; id: ItemId }

/**
 * A suggestion refused, for the tool to word as before: no own run by that id (`not-found`), an
 * unknown category slug, a body the area's reader could not read, an event with no start, the
 * store's own refusal (carried as the store gave it), or a raced item that is gone again.
 */
export type SubmitRefusal =
  | { refused: 'not-found' }
  | { refused: 'unknown-category'; slugs: string[] }
  | { refused: 'body'; problems: BodyProblems }
  | { refused: 'no-start' }
  | { refused: 'store'; answer: StoreAnswer }
  | { refused: 'not-stored' }

/** The flow the suggest tool asks of the core, bound to one request's stores by `cms.ts`. */
export type SuggestionFlows = {
  /** Files what the caller suggests as a held draft: filing never publishes (#2040). */
  submitSuggestion(
    caller: Caller | null,
    request: SuggestionRequest,
  ): Promise<Submitted | SubmitRefusal>
}

/**
 * The link check the publisher runs before an item goes live (#2042): asks each address now and
 * says whether it answers on the page it names (`domain/linkLanding.ts`). It never reads a page's
 * body, never asks an address on the server's own network, and never throws: anything it could not
 * read is a verdict that holds the item.
 */
export type LinkCheck = {
  /** One result per address given, in order; an address given twice is asked once. */
  check(urls: readonly string[]): Promise<LinkLanding[]>
}

/*
 * The review log (#2043): a separate reviewer's judgment of a waiting draft, bound to the version it
 * read, kept where no agent can write (`cms/agentReviews.ts`), for the site's publisher (#1976).
 */

/** What a reviewer reads of the review desks: the queue, each item and its body. */
type ReviewReadMethod = 'waiting' | 'read' | 'markdownOf'

/** What a reviewer reads of the waiting drafts of one kind. */
export type ReviewRead<Draft> = Pick<ReviewDesk<Draft, unknown>, ReviewReadMethod>

/** The review desks' reads, by the collection an item is in, and nothing else of them. */
export type ReviewReads = ReviewDesks<ReviewReadMethod>

/** An item a review names. */
export type ReviewedRef = { collection: (typeof SUGGESTION_COLLECTIONS)[number]; item: ItemId }

/** A review to keep: what was judged, by whom, and the run that filed the item. */
export type NewReview = ReviewedRef & {
  /** The item's title and the version token the reviewer read (`ReviewState.latestVersion`). */
  title: string
  version: string
  judgment: ReviewJudgment
  /** The reviewer's agent account, as the server checked it. */
  reviewer: ItemId
  /** The stored run that filed the item; `null` when it is no longer stored. */
  filingRun: ItemId | null
  /** When it was recorded, as an ISO date: the caller's time, never the store's clock. */
  at: string
}

/** A review as kept. */
export type StoredReview = NewReview & { id: ItemId; status: ReviewStatus }

/**
 * The reviews, written and read as the server: no API write reaches them. A reader acts only on
 * `pendingOf` (a failed supersede can leave older ones pending) and checks the item's latest version
 * again, since a save can land between the check and the write.
 */
export type ReviewLog = {
  /**
   * Keeps the review as `pending`, and marks every pending review of the same item stored before it
   * `superseded` at its time: of reviews recorded at once, the one stored last stays pending. Its id.
   */
  record(review: NewReview): Promise<ItemId>
  /** The pending review of this item, or `null`. */
  pendingOf(ref: ReviewedRef): Promise<StoredReview | null>
}

/**
 * The approved picture library (`modules/agents/pictures/`), as the server reads it now: the only
 * pictures an agent may put on an item, the owner's `setPictures` (#1671, #1935) and the scout's
 * `setDraftPictures` (#2044) alike. Agents never upload.
 */
export type PictureLibrary = {
  /** The names of every approved picture, the manifest checked against its rules on each read. */
  names(): Promise<ReadonlySet<string>>
  /**
   * The media item that shows this approved picture, made from the library file the first time it
   * is used and found again after; a name the library no longer lists rejects, and makes nothing.
   */
  mediaOf(name: string): Promise<PictureMedia>
}

/**
 * A picture's media item: its id, and the same item as a picture block in a body names it (the
 * store's own id, which a body keeps as it is).
 */
export type PictureMedia = { id: ItemId; inBody: number | string }

/**
 * What a storage adapter offers the composition roots (decision 0026, rule L12): the store itself
 * for this request (`storage`), the sign-in's stores, tickets and viewers on it, and the
 * authorization server on those stores for the MCP address `resource` (#1926), asking `accounts`
 * whether a token's account is still an agent's; given none, as the approval gives none because
 * issuing a code asks about no account, it exchanges nothing (#1929); and, for `cms.ts`,
 * what ends or deletes a client's credentials inside one Payload request (`revocationsFor`) and new
 * clients' public ids (#1936), the run log of one Payload request (`runLogFor`, #1930), and the
 * categories as a visitor reads them and the publish rule's settings on a store (#1933); and the review log of one request
 * (`reviewLogFor`, #2043); and, for the publisher (#1976), the review log's decisions of one
 * request, the reviewer's clients, the link check, and the approved-pictures check of one request;
 * and the approved picture library of one request (`pictureLibraryFor`, #2044, #1935); and the
 * follow-ups list of one request (`followUpsFor`, #2284).
 * `data/adapter.ts` exports exactly one value of this type, and nothing else.
 */
export type AgentsAdapter<Storage, Request> = {
  storage(): Promise<Storage>
  oauthStores(storage: Storage): OAuthStores
  revocationsFor(request: Request): CredentialRevocations
  clientIds: ClientIds
  authorizationServer(
    storage: Storage,
    resource: string,
    accounts?: AgentAccounts,
  ): AuthorizationServer
  consentTickets(storage: Storage): ConsentTickets
  viewers(storage: Storage): Viewers
  runLogFor(request: Request): RunLog
  categories(storage: Storage): CategoryStore
  publishRuleSettings(storage: Storage): PublishRuleSettingsStore
  reviewLogFor(request: Request): ReviewLog
  reviewDecisionsFor(request: Request): ReviewDecisions
  reviewerClients(storage: Storage): ReviewerClients
  linkCheck(): LinkCheck
  pictureLibraryFor(request: Request): PictureLibrary
  approvedPicturesFor(request: Request): ApprovedPictures
  siteDocuments(storage: Storage, origin: string): SiteDocuments
  followUpsFor(request: Request): FollowUpStore
}
