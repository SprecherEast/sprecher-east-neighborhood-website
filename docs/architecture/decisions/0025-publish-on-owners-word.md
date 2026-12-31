# 0025: Publishing on the owner's word: two OAuth-only tools publish a held suggestion he names

- **Date:** 2026-12-02
- **Status:** Proposed; point 1 extended by [0027](0027-revise-on-owners-word.md), so `publishItem` also makes a revision of a live item live; extended by [0032](0032-standing-permission-daily-run.md), a standing permission for the daily publishing run. It becomes Accepted when the owner has published a real held suggestion by naming it in chat, end to end through the Claude connection.
- **Issues and PRs:** #1659, #1669 (replacing #1660); builds on #1499 (scopes), #1501 (OAuth sign-in, decision 0023) and #1502 (the publish rule, decision 0024). Supersedes points 6 and 7 of decision 0024.

## Context

The owner reviews held suggestions and wants to publish one by telling his AI tool, not by signing
in to Admin. Summary of his decision (2026-12-02, Claude Duet chat, recorded on #1659): naming an
item in chat is his approval; publishing goes through the site's MCP only; no admin sign-in is
needed, not even once to reconnect. Until now nothing over MCP could publish an existing draft: the
publish rule (0024) publishes only a new routine item as it is created, with its switch off, and
`publish` offered no tool of its own.

The server cannot hear the chat. Whatever the tool allows, any caller on the same OAuth connection
can ask for, so the tool has to be the narrowest thing that serves his request.

## What we considered

- **Native and official:** the Payload MCP plugin has no operation that publishes a draft, and its
  collection `update` box would allow any edit of any field. Payload's own `update` with
  `_status: 'published'` publishes the latest draft as Publish in Admin does; used as it is, inside a
  custom tool under the plugin's `mcp.tools`.
- **Third party:** nothing applies; this is a site rule over Payload's drafts. No package.
- **Turning on the publish rule's switch:** publishes on its own, without his word. Not chosen.
- **Asking him to reconnect so a new token carries `publish`:** refused by his decision.

## Decision

1. **Two tools under `publish`, for OAuth only.** `publishItem` publishes one item still waiting in
   the review queue (`suggested`, with nothing of it live), named by collection, id and exact title.
   `unpublishItem` takes back only an item `publishItem` published. Neither creates, edits or
   deletes anything; staff content, approved, rejected and live items are refused, and an item that
   doesn't match gets one answer, so a reply never says whether an id exists.
2. **API keys never get them,** whatever their scopes: a key has no person behind its calls. They
   are not offered to a key and a call is a `403`, so Local Scout and every key-run job are kept out
   mechanically. The scope and the credential are checked before the tool runs and again inside it.
3. **The write is the server's,** made after the pure rules decide (`domain/publishOnRequest.ts`),
   with no user on it. An agent's own update is still refused by collection access and
   `holdSuggestions`, so this tool is the only path.
4. **The take-back fails closed.** It acts only when the item's newest decision is a publish on
   request and that publish is the item's latest save: every save adds a version carrying the record
   forward, so any save since (staff editing, an autosave, publishing again) ends it. When the
   version history can't be read, or holds no version before the latest, a save since can't be
   ruled out, so it refuses and nothing changes.
5. **Every publish and take-back is recorded** as a line added to `publishDecision`, below what the
   publish rule recorded, and in the log. This supersedes 0024 point 6: the field is written by the
   rule's hook and by these two server writes; still no API write reaches it.
6. **`publish` now offers tools.** This supersedes 0024 point 7: `publish` is still off for every
   client and key until an admin ticks it, and it still offers no collection write, but to an OAuth
   client it offers `publishItem` and `unpublishItem`.
7. **A one-time grant instead of a new sign-in.** A token's scope is fixed at consent, so the
   migration gives `publish` once to the switched-on clients with a redirect address on claude.ai or
   claude.com, and to the live, scoped tokens they hold, as the owner approved. No key changes.

## Consequences

- He publishes a queued suggestion by naming it; a wrong call publishes at most that one item,
  recorded and undone with `unpublishItem` or in Admin. Unticking `publish` on the client stops both
  tools on the next call.
- **What only words hold:** the server can't tell his chat from a scheduled run, or from content his
  AI tool read, on the same OAuth connection. The tie to his word is the tool descriptions, the
  run's own instructions and his AI tool's confirmation rules.
- **A read-then-write window:** the item is read and saved back to back on the server, and the
  database runs without transactions, so a staff save landing in the same instant is not seen. The
  worst outcome is one item published or taken back against a staff action made at that moment,
  recorded and undoable. A conditional update in Payload wouldn't close it without transactions.
- **A partial rollback:** the migration's `down` takes `publish` from every client with a Claude
  redirect, switched on or not, so it also removes a `publish` an admin ticked by hand; after a
  rollback an admin ticks it again where it is still wanted.
- Harder: the two tools are custom code beside the plugin, and the take-back depends on Payload
  keeping a version per save (`draftVersions`).

## Links

#1659, #1669, #1660, #1499, #1501, #1502, #1488; decisions [0023](0023-mcp-oauth-sign-in.md) and
[0024](0024-agent-publish-rule.md); [agent access](../agent-access.md#publishing-on-the-owners-word-publishitem-and-unpublishitem),
[agent OAuth](../agent-oauth.md#scopes), [security: access](../../guidelines/security-access.md).
