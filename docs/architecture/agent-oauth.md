# Agent OAuth

How an AI tool such as Claude signs in to the AI agent address (`/api/mcp`, #1501) with OAuth, and
what stops it going wrong. [Agent access](agent-access.md) says what an agent may do once in; the
[decision record](decisions/0023-mcp-oauth-sign-in.md) says why it is built this way. The flow is
the MCP authorization specification's: authorization code with PKCE, discovery by a 401, the
resource indicator.

## The flow

1. An admin creates the agent account (role `agent`) and registers the tool in Admin, under Agents,
   **OAuth clients**: a name, the agent account, its scopes (read only unless more is picked), an
   optional expiry and its redirect addresses. Saving makes the client
   ID. The tool is given the ID and no secret (every client is public; PKCE protects the code).
2. The tool calls `/api/mcp` with no token. It gets `401` and `WWW-Authenticate: Bearer
scope="read suggest publish runs review", resource_metadata="https://<site>/.well-known/oauth-protected-resource/api/mcp"`.
3. It reads that document (`resource` is the MCP address; `authorization_servers` is this site), then
   `/.well-known/oauth-authorization-server` (RFC 8414): the two addresses below, `S256` as the only
   method, no registration address. Both are served by routes under `/oauth/discovery/`, reached
   through the rewrites in `next.config.js`. A document answers only for the resource whose path it is fetched with (RFC 9728), so only `/.well-known/oauth-protected-resource/api/mcp` is served; it and the authorization-server document say the redirect carries `iss` (RFC 9207).
4. It sends the admin's browser to `/oauth/authorize` with the client ID, redirect address, PKCE
   challenge, state, `resource` and, if it wants more than `read`, `scope`. This visit comes from the tool's own site
   (`Sec-Fetch-Site: cross-site`). This page reads no session, so it shows no account; the approval
   ignores one on a request from another site (`getViewer`, `isFromAnotherSite`; from Payload 3.94
   Payload's own check would accept the cookie on such a visit). This page then checks the request (below),
   says who is asking and where it returns to, and offers **Continue to approval**.
   That link goes to `/oauth/approve` on this site, carrying the checked request and nothing
   secret, so the browser sends the session and the page checks everything again. There a signed-in
   admin is asked to **Allow this connection**, with the tool's name, the host it returns to, the
   agent account and what it will be able to do (its scopes). A visitor is told to log in with an admin account and is sent back to the same
   request after logging in (`/login?next=`, which only returns to `/oauth/approve`). An editor is
   told an admin is needed. Google sign-in lands on the account page, so after it the admin starts
   again from the tool. Each visit to either page counts against 30 a minute per connection.
5. Allow makes a code bound to the challenge, the redirect address and the resource, and sends the
   browser back to the tool. The tool posts the code and the PKCE verifier to `/oauth/token`.
6. It receives an access token (an hour) and a refresh token (30 days, replaced on each use), and
   calls `/api/mcp` with `Authorization: Bearer <access token>`.

What the owner does at connect time: register the client, give the tool its ID and the two addresses
(or just the MCP address, so it finds them), log in as an admin, and press **Allow this connection**.

## Where things are

| Part                                              | File                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Rules: redirect addresses, audience, token checks | `domain/oauth/redirectUri.ts`, `resource.ts`, `tokens.ts`                                         |
| The request, the ticket, the documents            | `domain/oauth/authorizeRequest.ts`, `consent.ts`, `metadata.ts`                                   |
| Hashing and generating credentials                | `data/oauth/secrets.ts` (Node `crypto`: random bytes and HMAC-SHA256)                             |
| Signing the approval's ticket (#1927)             | `data/oauth/consentTickets.ts` (HMAC-SHA256 with the site secret)                                 |
| Storage the OAuth library asks for                | `data/oauth/model.ts`, `credentials.ts`, `clients.ts`, `credentialRow.ts`                         |
| The OAuth library, behind its port (#1926)        | `data/oauth/authorizationServer.ts`; the port in `domain/ports.ts`                                |
| The two pages, approval and token address         | `application/oauth/*.ts`, `actions.ts`, `ui/Co*.tsx`, `src/app/(frontend)/oauth/`                 |
| The check on every call (#1936)                   | `application/oauth/checkAccessToken.ts`; its edge `cms/oauth/authenticateBearer.ts`, `cms/mcp.ts` |
| Collections, and what their hooks revoke (#1936)  | `cms/oauth/oauthClients.ts`, `oauthTokens.ts`; `data/oauth/revocations.ts`                        |

`@node-oauth/oauth2-server` 5.3.1 does the protocol: it validates the code, the PKCE verifier (S256
only, 43 to 128 characters), the redirect address, the state and the client, spends the code before
it checks the verifier, and builds the error and token answers. It sits behind the area's
authorization-server port (`issueCode`, `exchange`): only `data/oauth/authorizationServer.ts` imports
it, and the use cases hear a code or tokens, a standard OAuth error name or `server_error`, never its
messages (#1926). We supply storage, the checks it
leaves to a model, and everything it does not do: discovery, the resource, consent, audience
checks on every call.

### How the sign-in is bound

- **The two pages** (#1925, #1927): their use cases take the ports first (`ClientRegistry`,
  `AgentAccounts` for the agent's display name, `ConsentTickets`), then this site's addresses, the
  request and the time, and read no session, clock or storage of their own. `server.ts` and
  `actions.ts` read the headers, the clock and the addresses and bind them to `data/adapter.ts`, and
  the ticket is signed on the adapter's side with the site secret over the admin's stored id, so the
  secret never reaches a use case.
- **The approval** (#1926): its use case (`decideConsent`) takes its ports the same way
  (`ClientRegistry`, `ConsentTickets`, `AuthorizationServer`), with this site's addresses and the
  time: it checks the admin, the ticket, the client and its address, the request and the scopes
  again, in that order, and only then asks the authorization server for a code.
- **The library's storage** (#1924): the library's model reaches storage only through the sign-in's
  three ports in `domain/ports.ts` (`ClientRegistry`, `CredentialStore`, `AgentAccounts`), with ids
  as the kernel's `ItemId` and the clock passed in; `data/adapter.ts` binds the first two.
- **The accounts** (#1929): the sign-in reads no account itself. Accounts supplies a reader (an
  account's id, name and whether it is an agent's), the approval page and the token route hand it
  in, and `agentAccountsOf` (`domain/agentAccounts.ts`) makes `AgentAccounts` of it. Only a plain yes
  counts: an account that is gone, has another role or can't be read ends the exchange with no
  tokens. The approve button hands in none, since issuing a code asks about no account, and a server
  given none exchanges nothing (`src/app/(frontend)/oauth/token/token.payload.test.ts`,
  `application/oauth/guards.payload.test.ts`).

### The check on every call

Each `/api/mcp` call with an access token is decided anew, and nothing of the last call is
remembered (#1936):

- **The core decides** (`checkAccessToken`), in this order: a credential is stored for the token; it
  is an access token, live, unrevoked, for exactly the MCP address, and its client is on, unexpired
  and acts as the same agent account; nothing of its family was revoked; its account is still an
  agent's, asked of Accounts' reader. Its yes names the client's record, the account and the scopes.
  Its no has no reason, not even for the code that called it.
- **The edge serves it** (`authenticateOAuth`): any no is the same 401 with the same challenge. For a
  yes it reads the stored account from Accounts (`findAgentUser`), because the MCP plugin applies
  collection access to it; an account that stopped being an agent's in between is that 401 too.
- **A read that fails lets nobody in.** A failed account read is the same 401, and Accounts logs the
  account's id with the error's class name and database code (`Error SQLITE_BUSY`), never the error.
  A failed read of the token or its family is a 500 that says nothing of it.
- **`src/payload.config.ts` hands in** Accounts' two reads, because one area may not import another,
  and `cms.ts` binds the check to that request's stores with the time.
- **An admin's change in Admin** (a token revoked, a client moved or deleted) reaches the tokens
  through two methods of `CredentialStore` made for those hooks, `revokeUnrevoked` and
  `deleteAllOfClient`, which run inside the save's own request through Payload's own update and
  delete. They are not the sign-in's `endFamily`, one database statement that no token being saved
  can slip past, and the two stay apart.

`cms/oauth/mcpRefusals.payload.test.ts` proves each refusal through the real address, and
`testing/oauthRevocationContract.ts` holds both stores to the revocations.

## Scopes

Each client, and each MCP API key, holds named scopes and an optional expiry (#1499), set in Admin
under Agents with no code change. The pure rules are `domain/scopes.ts`; `cms/scopes.ts` applies
them in `overrideAuth`, after the credential is known.

| Scope     | Lets the AI agent                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read`    | `findEvents`, `findPosts`, `findCategories`                                                                                                                                                                                                                                                                                                                                                                       |
| `suggest` | `submitSuggestion`, `reportItem`, `setDraftPictures`, which puts approved library pictures on a draft its own run filed (#2044), the follow-ups list (`findFollowUps`, `saveFollowUps`, #2284), and its own run log (`findAgentRuns`, `createAgentRuns`, `updateAgentRuns`), which the tools attach to                                                                                                            |
| `publish` | `publishItem` and `unpublishItem`, on the owner's word in chat (#1659) or his standing permission ([0032](decisions/0032-standing-permission-daily-run.md)), `setPictures`, which puts approved library pictures on a held suggestion (#1671), and `draftRevision`, which drafts a revision of a live item (#1488); it never lets `submitSuggestion` publish, since filing never publishes (#2040, decision 0029) |
| `runs`    | `findAgentRuns` over every agent's runs and reports, read only (#1698)                                                                                                                                                                                                                                                                                                                                            |
| `review`  | `findReviewQueue` and `recordReview`, to an OAuth client only (#1976): read the drafts another agent filed and record a judgment of one (#2043, #2044); never held with `suggest`, `publish` or `runs`                                                                                                                                                                                                            |

- **Narrow only.** The settings the plugin serves are rebuilt as the overlap of the scopes and the
  key's own boxes (or, for OAuth, the address's options). The agent account's collection access is still
  the final word, and no scope allows a raw write to events, posts or categories.
- **`publish` is off until an admin gives it** (#1502, [decision 0024](decisions/0024-agent-publish-rule.md)).
  Filing a suggestion never reads it: `submitSuggestion` always stores a draft (#2040,
  [decision 0029](decisions/0029-filing-never-publishes.md)). To an OAuth client, never an API
  key, it offers `publishItem` and `unpublishItem`, which
  publish a held suggestion or a revision, on the owner's word or his standing permission ([agent access](agent-access.md#publishing-on-the-owners-word-publishitem-and-unpublishitem)),
  `setPictures`, which puts approved library pictures on one ([agent access](agent-access.md#pictures-on-the-owners-word-setpictures)),
  and `draftRevision`, which drafts a revision of a live item while it stays up
  ([agent access](agent-access.md#revising-a-live-item-on-the-owners-word-draftrevision)).
  A client connected before it was given `publish` must connect again to get it, with one exception:
  the publish-on-request migration (#1659) gave `publish` once to the switched-on clients with a
  redirect address on claude.ai or claude.com and to the live tokens they already held (a token
  holding no scope was left alone), because the owner approved that change in place of signing in
  again (2026-12-02). No API key's scopes changed.
- **`runs` is off until an admin gives it** (#1698). It reads every agent's run log, reports
  included, and writes nothing: no tool, no create or update, and run updates stay the agent's own
  even with `suggest`. Collection access reads it from the request, like `publish`. It also lets a
  publishing caller name any agent's run as the one an item was reviewed from (`sourceRunId`). The run
  reports migration gave it once to the switched-on Claude clients and their live tokens, as the
  publish grant did, so the owner's own AI tool reads a scheduled run's report from any session;
  no other client and no API key changed.
- **`review` stands alone** (#2044). It is never held with `suggest`, `publish` or `runs`, so the
  agent that judges a draft never filed it, never publishes it, and can't read who filed it. Saving a client or key that holds both
  is refused (`scopeConflict`), and a record that holds both anyway, saved before the rule, has
  `review` dropped at every request (`separateScopes`), so it fails closed. Who reviewed is the
  credential's account, never an argument. Its two tools are offered only to an OAuth client
  (`OAUTH_ONLY_TOOLS`, #1976): an API key may still be saved with `review`, as with `publish`, but is
  offered neither tool and its call to one is refused, because the site's publisher counts a review
  only while every OAuth client of the reviewer's account is on and holds `review`.
- **A request gets the minimal scope.** With no `scope` it gets `read`; the metadata and the `401`
  advertise every scope, so a standard client can ask for what it needs; the client's record caps
  what any token gets, and a new client's record holds `read` only. A request names scopes from our list or is refused (`invalid_scope`); what the
  client's record does not allow is dropped before either page (the approval lists only what is
  granted), and the request is refused only if nothing is left.
- **A token has at most what the record allows now and what was approved.** The record is read at every
  request, so narrowing a client takes effect on its next call, while widening it does not widen a token
  already issued.
- **An out-of-scope call** to a tool a scope covers is `403` with `WWW-Authenticate: Bearer
error="insufficient_scope", scope="<needed>"`, so a client can ask again for more; the tool is not
  offered or run either way.
- **Expiry.** A client or key past its expiry is refused like an unknown one (a client's refresh tokens
  too); an admin sets a later time or clears it to bring it back. Switching a client off (or unticking
  "Enable API key") stops one tool at once and leaves the others.
- **Existing keys** (Local Scout's among them) got `read` and `suggest` when the scopes arrived, so
  their rights did not change.

## Threat model

| Threat                                    | What stops it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A code sent to an attacker's address**  | Clients are registered by hand with their redirect addresses. A request's address must equal one of them as text; no wildcard, no prefix, no case change, no other scheme. Only an `http` loopback address may vary its port (RFC 8252), written one plain way, with no fragment or username. An unmatched address is shown on the site and nothing is redirected: an error sent to an unchecked address would be the attack. Errors reach the tool only after the address is trusted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Open redirect through errors**          | See above; `redirectBack` builds the URL from the registered address and sets only `code`, `state`, `error`, `error_description` and `iss`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **A token leaking**                       | Stored only as an HMAC with the site secret, so a copy of the database proves nothing; shown once to the tool; the hash column is readable by no one through the API. The token address sets `Cache-Control: no-store`. Tokens are accepted only in the `Authorization` header, never a query. Nothing logged holds a token: an unexpected error answers a fixed `server_error`. The consent page's address (it holds the state and challenge, not a token) is `noindex`, and its referrer policy is `same-origin` (the first page keeps `no-referrer`): nothing is sent to another site, and a form posted before the page has hydrated carries our own origin instead of `Origin: null`, which Next refuses. An access token lasts an hour.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **A stolen code**                         | PKCE S256 binds the code to a secret only the tool holds. A code lasts two minutes, is spent by the first try (a wrong verifier included, so it cannot be guessed at), and cannot be used twice; a second use revokes what the first made.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Replay of a refresh token**             | Each use spends it atomically (one conditional `UPDATE`) and issues a new one. A spent one used again, or two at the same moment, ends the whole family: every code, access token and refresh token from that approval. The revocation is one `UPDATE`; saving a request's new tokens checks the family before and after, and if it has ended refuses the request and revokes what it saved, so the request that got in first is cut off too; and every use (`getRefreshToken`, the MCP check) looks for a revoked row in the family again. The same holds for two exchanges of one code.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **CSRF on consent**                       | Only an admin's session reaches the approval. `getViewer` ignores the session on a request from another site (`isFromAnotherSite`, our own check, so a Payload update can't loosen it); on a same-origin or same-site visit, or a typed address, Payload reads it (so a page on a sibling subdomain would pass), and the buttons are server actions, which Next.js only runs for the site's own origin. Each carries a ticket: an HMAC over the admin's account, the whole request and an expiry (ten minutes), so a forged or changed request, another admin's ticket or an old one is refused. The client and address are checked again. Both pages send `frame-ancestors 'none'` (`NO_FRAMING_PATHS`, `/oauth/approve` included, pinned in `src/app/apiHeaders.test.ts` and read from the response in `e2e/connection.spec.ts`), so no other site, a sibling subdomain such as a pull request preview included, can frame the approval and have it clicked.                                                                                                                                                                                                                                                                                                                                                             |
| **A token for the wrong service**         | The request must carry `resource` equal to the MCP address, the token stores it, and every `/api/mcp` call checks it again (RFC 8707, MCP spec). A token for another address, or issued before the site's address changed, is refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **An agent gaining more than its scopes** | A token acts as the client's agent account, with the scopes its client holds. With every scope it reaches what an API key with every box ticked reaches, plus the four tools that act on the owner's word (`publishItem`, `unpublishItem`, `setPictures` and `draftRevision`, under `publish`), which no API key ever gets. The account must still be an agent at every call. No client can act as staff: the client's account is filtered to the agent role on save. Filing never publishes (#2040); publishing goes through `publishItem` and `unpublishItem`, which publish or take back one queued suggestion, named by id and exact title, on the owner's word or his standing permission ([0032](decisions/0032-standing-permission-daily-run.md)) and nothing else ([agent access](agent-access.md#publishing-on-the-owners-word-publishitem-and-unpublishitem)). `setPictures` changes only such a suggestion's cover and the picture lines in its text, with pictures from the approved library, never a file or a link ([agent access](agent-access.md#pictures-on-the-owners-word-setpictures)). `draftRevision` saves a draft revision of one named live item, with a fixed list of fields, never published by itself ([agent access](agent-access.md#revising-a-live-item-on-the-owners-word-draftrevision)). |
| **A reviewer judging its own work**       | `review` is refused on save beside `suggest`, `publish` or `runs`, and dropped at request time if a record holds both. The reviewer's account is the credential's; a draft its own agent filed is never listed and a review of one is refused. A review names the version it read, and any later change makes it stale. Recording publishes nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Guessing at the token address**         | 30 requests a minute per connection, only two grants, fixed error names, a body read no further than 8 KB as it arrives (and Caddy's 256 KB cap, #1508).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Someone registering themselves**        | No registration endpoint, and the collections are admin-only in every operation; token rows cannot be created or edited through the API except to revoke, and a revoked row cannot be un-revoked or its date moved.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## The reviewer's and the scout's connections (#2044)

The review-connections migration adds two agent accounts (`reviewer@agents.invalid`,
`scout@agents.invalid`: a reserved domain, no inbox, no password) and an OAuth client for each:
**Claude reviewer** (`read`, `review`) and **Claude scout** (`read`, `suggest`). The scout holds no
`runs`: `suggest` gives it its own run log, which is all its report and its Patterns read
(`intelligence/scheduled-run.md`), and `runs` would show it every other agent's reports. Runs the
scout made on the shared Claude client stay that account's, so its Patterns start afresh on the
new connection. Each is a public client with a client ID generated at migration time and no
secret, and the claude.ai and claude.com redirect addresses of the Claude client copied at that
moment. A database with no Claude client gets neither. Rolling back deletes the two clients it
made (by name, on their accounts) and their tokens, never another client of those accounts, and
each account unless it still has a run, a report on an item, a review it recorded, an MCP key,
another OAuth client or a token; applying again reuses it and makes new client IDs. Both clients
carry Claude redirect addresses, so a later migration finds the Claude client with
`OWNERS_CLAUDE_CLIENTS`, which leaves them out, and a test fails one that uses `CLAUDE_CLIENTS` or
`WITH_CLAUDE_REDIRECT`.

After the deploy the owner, for each of the two:

1. In Admin, under Agents, **OAuth clients**, opens the client and copies its client ID.
2. In Claude, adds a custom connector with the site's MCP address (`https://<site>/api/mcp`) and,
   under the advanced settings, that client ID. The connector's name says which it is.
3. Presses **Connect**, logs in as an admin if asked, checks the agent account and scopes on the
   approval page, and presses **Allow this connection**.

Before either connection is used, the City's neighborhood grants source is narrowed: its registry
entry says `waitsForOwner` (#2232), so the publisher holds every item at its locations and never
trusts it, whatever the reviewer records.

Check first that Claude keeps two connectors at the same MCP address apart. If it refuses the
second, the fallback is a second MCP address for the reviewer with its own protected-resource
document, so each connector has an address of its own; it is not built.

## Revoking

Set **Revoked at** on any row of **OAuth tokens** (its family goes with it); switch the client off
(its tokens stop at the next call and no refresh works); delete the client (its tokens are deleted);
or change the account's role (the next call is refused). Moving a client to another agent account revokes all its tokens at once, and a token is also refused when its account is not the client's. A revoked row stays revoked: the date cannot be cleared or moved.

## Not covered yet

Publishing by an agent (#1502), client ID metadata documents and dynamic
registration, a return address after Google sign-in, a limit shared across more than one server process, deleting old token rows, and the Caddy path-through
for `/.well-known/` (#1508).
