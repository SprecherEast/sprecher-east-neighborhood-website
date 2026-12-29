# 0029: Filing a suggestion never publishes it; only the site's publisher does, after a separate review

- **Date:** 2026-12-14
- **Status:** Proposed; amended by [0032](0032-standing-permission-daily-run.md): filing still never publishes, but the site's publisher is no longer the only one that publishes a filed item. It becomes Accepted when the site's publisher (#1976) has published a reviewed scout item end to end, with filing still a held draft.
- **Issues and PRs:** #2040, under the epic #1973; amends the write path of decision [0024](0024-agent-publish-rule.md) (points 1, 3 and 4); the publisher that takes it over is #1976.

## Context

Decision 0024 put the publish rule inside `submitSuggestion`: a new item was published as it was
filed when the client held `publish`, the switch was on and the caller's own judgment said
`routine`. Summary of the owner's decision (2026-12-13, voice, relayed by the chief of staff,
recorded on #1973): scout items that pass every check go live on their own, decided by the site's
own publisher once a separate reviewer has judged them, never on an agent's say-so.

Filing is the wrong moment for that decision. The picture and the separate review don't exist yet
when an item is filed, and the judgment filing reads is the filing agent's own. The scout and the
owner's chats share one Claude connection that holds `publish` (see
[security: access](../../guidelines/security-access.md)), so with the switch on, any caller on it,
the scout included, could publish its own item by sending a routine judgment.

## What we considered

- **Native and official:** Payload's drafts already keep a filed item a draft; nothing new is needed
  to file one. Used as they are.
- **Third party:** nothing applies; this is a site rule over Payload's drafts. No package.
- **Keeping the rule at filing for clients other than the scout:** the server can't tell the scout
  from the owner's chats on one connection, so this keeps the gap. Not chosen.
- **Taking `publish` from the shared connection:** it also carries the owner's tools
  (`publishItem`, `setPictures`, `draftRevision`), which he uses. Not chosen; separate connections
  for the scout and the reviewer are their own step (#2044).

## Decision

1. **Filing never publishes.** `submitSuggestion` stores every new event or post as a held
   `suggested` draft, whatever the client's scopes, the site-wide switch or the judgment say. It
   asks the store for no publish, and does not read the publish rule's settings.
2. **A fixed reason.** The draft records "it was filed for review, and filing never publishes" in
   `publishDecision`, in the rule's fixed words (`HOLD.filed` in `domain/publishRule.ts`), with the
   reason a named source run was not recorded when there is one (`HOLD.sourceRun`).
3. **The same tool for every caller.** `judgment` is still accepted, so no caller's run breaks, and
   it is never read. The pinned schema changes only in its descriptions. The answer keeps its shape,
   with `published` false, and the duplicate and race answers are unchanged.
4. **No fallback to keep.** With no publish attempt, a refusal or failure of the store reaches the
   caller as it came; 0024 point 3's fallback from a failed publish to the held draft is gone with
   the attempt.
5. **The rule is the publisher's.** `decidePublish` and its settings stay as they are, for the
   site's publisher job (#1976), which runs it only after a separate review exists. The Admin switch
   (Agents, Publish rule) now describes that publisher.

## Consequences

- No client, key or item text can publish anything by filing it; the scout's own connection can
  only draft. Publishing on the owner's word (decision 0025) is unchanged.
- The switch does nothing until the publisher exists, so turning it on before then publishes
  nothing.
- The ticket that lets `holdSuggestions` accept a published create (0024 point 4) is no longer asked
  for by filing; it stays in the review queue until the publisher settles how it publishes.
- Harder: a caller that sends a judgment does work the server ignores; the scout already sends none.

## Links

#2040, #1973, #1976, #1502, #1659, #2044; decisions [0024](0024-agent-publish-rule.md) and
[0025](0025-publish-on-owners-word.md); [agent access](../agent-access.md#submitsuggestion),
[security: access](../../guidelines/security-access.md).
