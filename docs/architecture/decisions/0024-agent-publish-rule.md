# 0024: The publish rule: the server decides when an AI agent's item is published, the caller only proposes

- **Date:** 2026-12-01
- **Status:** Proposed. It becomes Accepted when the owner has turned the switch on for a real client and a routine item has gone through end to end. Points 6 and 7 superseded by [0025](0025-publish-on-owners-word.md); its write path (points 1, 3 and 4) amended by [0029](0029-filing-never-publishes.md): filing never publishes, and the rule is the site's publisher's.
- **Issues and PRs:** #1502, under the epic #1498; builds on #1499 (scopes) and #1501 (OAuth sign-in, decision 0023).

## Context

Until now an AI agent could never publish: `submitSuggestion` stored a held `suggested` draft and
`holdSuggestions` forced every non-staff create to a draft. Summary of the owner's decision
(2026-11-26, voice session, recorded on #1502): a connected AI tool may publish a new item at once
when it is clearly safe and routine (events and practical updates from trusted sources, such as
collection days and closures); safety items, and anything sensitive or uncertain, stay drafts for
his approval. For the first release the calling AI's own structured verdict is enough, with no
second classifier, and the server-side gate decides: no item text can unlock it.

A model judging its own item is weak protection against a prompt-injected page, so the verdict is
only one condition among several the server checks from facts the caller cannot change.

## What we considered

- **Native and official:** Payload's drafts (`_status`), collection and field access, `beforeChange`
  hooks, globals and versions do the enforcement, the switch and the rollback. No official plugin
  gates content by a rule. Used as they are.
- **Third party:** nothing applies; this is a site rule over a plain structured field. No package.
- **An independent server-side classifier at publish time:** stronger, but it adds a model key, a
  cost and a vendor. Left out by the owner's decision for the first release; the gate is built so
  one can be added as another condition.
- **A separate `submitItem` tool:** two write paths to keep in step. Not chosen: `submitSuggestion`
  stays the one write path and publishes only through the rule.

## Decision

1. **One write path.** `submitSuggestion` creates the item as the agent, as before. The pure rule
   (`src/modules/agents/domain/publishRule.ts`) decides from: the scopes the request's credential
   holds (recorded server-side on the request when the credential is checked, never sent), the
   site-wide switch and its category list (an admin-only global, read at every call), the item
   being new, its kind (event or post), every category on the list, a source name and a web link,
   a source id (the `externalId` prefix) that is not on `safety.yaml`'s always-held list and is an
   official source in `sources.yaml`, a link that is at no always-held source's location and is
   within one of that source's own locations, and a complete structured judgment (`verdict`,
   `reason`, the safety definition's `version`, every `stage` routine, no sensitive topic, no
   review flag) that says `routine`.
2. **Sources are located, not just named.** Each source's locations are generated from its
   `canonicalUrl`, `feedUrl` and `example.url`: the host without `www.` and the first part of the
   path, since several sources share a host (the police incident reports, the City's news and its
   parks events are all on the City's site). A link at an always-held source's location is held
   whatever source the item names, so a police report labelled as City news stays a draft. A
   trusted source's link must sit within its own locations, read plainly: only an `https:` link
   with no user name, password or port, whose path once decoded holds no encoding, backslash,
   `;` or dot segment, is ever within one (a `..;` segment climbs a level on some servers). A
   source whose items span parts of its site lists an address in each, or its items stay drafts;
   an always-held source with no address stops the generator.
3. **Same call, same shape, a draft whenever anything fails.** A failed condition, an unreadable
   judgment, or a publish attempt that fails for any reason but the same item being stored already
   (which answers `duplicate`), such as the collection's own validation, a hook or the database, is
   stored as the usual held draft, answered `{"status":"created","id","published":false}`, with
   no reason given back, so the caller has nothing to retry against. Without a transaction a
   failed attempt may have stored the item already: the server looks it up by its own source id
   (never by fingerprint, which another item may share) and sets it back to a held draft, never
   storing it twice. If that fails too, the caller gets an error and a retry answers `duplicate`.
4. **The unlock is a server-made ticket.** The tool passes the decision to the create as a ticket
   in the request context (`src/platform/payload/publishTicket.ts`): an object held in a
   module-private set, bound to the collection and the source id, spent when the create ends.
   `holdSuggestions` publishes a non-staff create only with such a ticket that allows it, and only
   on a create; any other agent write is still refused. Nothing JSON can express is in that set.
5. **One definition.** `intelligence/safety.yaml` and `intelligence/sources.yaml` stay the only
   definitions; `src/` reads a generated copy (`publishRule.generated.ts`,
   `npm run generate:publish-rule`) and a test fails when it differs from the YAML. The tool shows
   the caller `safety.yaml`'s meaning to judge against.
6. **Every decision is recorded** on the item in a staff-only field (`publishDecision`) that no
   API write reaches, staff's included; only the hook sets it from the ticket. It says "published
   by the publish rule" or every reason it was kept as a draft, in fixed words, never the item's
   own. A published item is reverted from its versions in Admin.
7. **`publish` is a grantable scope**, off for every client and key until an admin ticks it; it
   offers no tool and no collection write of its own. The switch starts off with no category, so
   nothing changes until the owner turns it on.

## Consequences

- `holdSuggestions`'s refusal of agent publishing (#1488 line) has exactly one exception: a create
  carrying the rule's ticket.
- Stopping it is one switch in Admin (Agents, Publish rule), or unticking `publish` on a client or
  key; both apply on the next call. An OAuth client given `publish` later must connect again, since
  a token never widens.
- The scout keeps drafting: it sends no judgment and its key has no `publish` scope.
- A trusted source's link must be within that source's own locations, so a new official site, or
  a new part of one, needs a `sources.yaml` address before its items can be published directly.
- Harder: a change to `safety.yaml` or `sources.yaml` needs the generated copy run again (CI fails
  until it is).

## Links

#1502, #1498, #1499, #1501, #1488, #1489; [agent OAuth](../agent-oauth.md#scopes),
[security: access](../../guidelines/security-access.md); MCP specification, security
considerations (token audience and privilege restriction); Payload MCP plugin documentation
(custom tools run with the caller's access).
