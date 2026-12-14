# Decision 0026: AI agent access

This file is the part of [decision 0026](../0026-architecture-model.md) for AI agent access: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/agents`
- **Epic:** #1923

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-13, step 1 of epic #1923 (#1924), within the same decisions: the OAuth sign-in's storage sits behind three ports of the area's own (`ClientRegistry`, `CredentialStore`, `AgentAccounts`, with `AgentsAdapter`, in `src/modules/agents/domain/ports.ts`), held to one contract suite by the Payload stores and an in-memory fake; the OAuth library's model reaches storage only through them, ids cross as the kernel's `ItemId`, and hashing stays inside the store. The use cases and the MCP credential check are unchanged and move in later steps (#1925, #1926, #1936).
- **Amended:** 2026-12-13, step 2 of epic #1923 (#1925), within the same decisions: the two sign-in pages' use cases (`checkAuthorization`, `continueAuthorization`, `beginAuthorization`) take the area's ports first (`ClientRegistry`, `AgentAccounts` with a display name, and the new `ConsentTickets`), this site's addresses and the time, and import nothing from `data/`, Next.js or `server-only`; who is asking is the kernel's `Viewer`, read through the new `Viewers` port; `server.ts` and `actions.ts` bind them through `data/adapter.ts` alone, and `data/oauth/viewer.ts` reads no Next.js. The approval's own use case (`decideConsent`) takes its ticket check from `ConsentTickets` and moves onto the ports with the authorization server (#1926).
- **Amended:** 2026-12-13, step 3 of epic #1923 (#1926), within the same decisions: the OAuth library sits behind the area's authorization-server port (`AuthorizationServer`, with `issueCode` and `exchange`, in `src/modules/agents/domain/ports.ts`), implemented in `data/oauth/authorizationServer.ts` alone with every library setting unchanged; `decideConsent` and `exchangeToken` take their ports, this site's addresses and the time, and import nothing from `data/`, the library, Payload or `server-only`; `server.ts` and `actions.ts` bind them. The record's §3.1 item 13 and its §3.2 row now say the port is built.
- **Amended:** 2026-12-13, step 4 of epic #1923 (#1927), within the same decisions: the consent ticket's signing moves to the adapter side; `domain/oauth/consent.ts` keeps what a ticket binds (`consentText`) and when it expires (`consentExpiry`, `readTicket`) and imports no Node built-in, and `data/oauth/consentTickets.ts` implements `ConsentTickets` with the site's secret, the same HMAC-SHA256 and the constant-time comparison. Of the record's §3.1 item 7, only `domain/oauth/secrets.ts` is left.
- **Amended:** 2026-12-14, step 3 of the shared suggestion contract in epic #1869 (#1872), within the same decisions: `submitSuggestion` and `createSuggestion` file a new suggestion through the suggestion contract of the area that owns it (`SuggestionIntake` in `src/platform/lib/suggestions.ts`: News's for posts, Events's for events), passed by `src/payload.config.ts` to `createMcpOptions` in `cms/mcp.ts`, and make no Payload call on `posts` or `events` themselves; the publish rule, the held-draft fallback and every answer an AI tool sees are unchanged. The contract's `audience` became a list, as the tool and the stored field have it. Of the record's §3.1 item 23, `publishItem`, `draftRevision` and the reads of `categories` are left.
