---
name: refactor-to-ports
description: Moves an existing business area onto its own ports so its core (domain/ and application/) no longer depends on Payload, Next.js or React. Covers planning the steps from the area's map findings, keeping behavior the same, the port in the core's words, a Payload adapter and an in-memory fake held to one contract suite, binding in server.ts, switching the area's lint rules on, and small reviewable pull requests. Use when refactoring an area onto its storage port or a shared trait, clearing an area's L3, L4, L12, D2 or D3 findings as a whole, or planning that work. For new code in an area, or a single lint or map finding, use write-code.
---

# Refactor a business area onto its ports

The goal is a core that is ours: the area's rules and use cases in plain TypeScript, with Payload,
Next.js and React only at the edges, so the core could move to another store or another front end.
The target shape and its rules live in
[decision 0026](../../../docs/architecture/decisions/0026-architecture-model.md): the layers in
§1.4, the rule ids in §2, and how an area moves onto its storage port, a shared trait or the
Content changed port in §3.2. The [architecture README](../../../docs/architecture/README.md) gives
the plain-words view. This skill is the order of work and the checks around it, learned from the
first area that did it. [`write-code`](../write-code/SKILL.md) still governs placement,
tests first and small files.

The Events area is the worked example: its files, its steps and its pull requests are in
[`references/events-walkthrough.md`](references/events-walkthrough.md). Read it before you plan.

## 1. Measure, then plan the steps

Run `npm run knowledge:map` and list the area's findings by rule id. They are the scope, and the
same run at the end is the proof, so keep the numbers. Read the area's note
([`docs/knowledge/index.md`](../../../docs/knowledge/index.md)) and the record's §3 items that
name the area.

Plan the work as an epic with one sub-issue per step, in this order, because each step stands on
the one before:

1. **Kernel types** the area's own types rest on (images, rich text): the core cannot be free while
   its types are Payload's.
2. **The storage port** (clears L3, L4, L12).
3. **Shared traits** such as categories, through the content base (clears D2, D3).
4. **Hooks** (L8): areas whose saves refresh pages already announce through the Content changed
   port, so what is usually left is a hook that holds a flow of its own; it calls a use case instead.

Skip a step the area doesn't need. Record on the epic what the port promises (for example "only
what a visitor may see") before code, so every step builds on the same contract. Settle technical
choices yourself, and ask the owner only what the [ground rules](../../../AGENTS.md#ground-rules)
leave to him.

## 2. Keep behavior the same

A refactor changes the shape, not what anyone gets, so a reviewer can trust the diff. Before you
move code, make sure tests pin what the area does today. Compare the area's screens before and
after (main and the branch on copies of one database, phone and desktop), including editor
preview. Name any intended difference in the pull request, with its reason.

## 3. Write the port in the core's words

Write the port from what the use cases call today, and nothing more. Keep Payload's vocabulary
out of it (filters, sort, depth, draft fields, collection slugs, stored relation shapes), because
that vocabulary is exactly what the port is there to hide. That covers what comes back too: paging
results use the kernel's `FeedPage` and `FeedMore` (`items`, `total`, `pageCount`), never Payload's
`docs` or `totalDocs`, and ids are the kernel's opaque `ItemId`, never the number the database
generates; the adapter translates both at the edge. Values the core hands back to the store, such
as a paging bookmark or an id, are opaque, and a store treats one it never gave as naming nothing. Failures
are outcomes too: a method answers in the core's words (`refused`, `invalid-link`), never the
store's error or status; the adapter translates them and throws on only its own failure, which the
use case answers as a server error (#1838).

State who may see what as a rule in `domain/` (record 1.8) and make it a promise of the port;
Payload's access check stays as a second lock, never the only one.

Write the contract suite next, before the adapter: cases that name behavior (visibility, order,
dates and the site timezone, paging, a missing item), never the store that runs them.

## 4. Two stores pass one contract

Reshape the existing `data/` queries into the Payload adapter, with mappers as the thin translator:
fields that match pass through; relations, rich text and images are translated. Write the
in-memory fake in the area's `testing/` folder, and run the use-case tests on it. Run the one
contract suite against both stores. The fake is only worth trusting when it agrees with the real
store, and passing the suite is the proof that a second store could stand in.

## 5. Move the use cases, bind at the edge

Each use case takes the port as its first argument and imports nothing from `data/`, Next.js,
React or `server-only`; pure rules it held move to `domain/`. Keep page addresses, screen props,
visible wording and the clock out of the core too: a use case takes `today` as an argument and
answers in the area's own types, and `ui/` makes the links, labels and props, because another
front end brings its own and no lint check sees them. Bind the adapter in `server.ts` through
`data/adapter.ts`, with per-request memo, draft mode and the clock there, at the edge. Thin `cms/`
hooks to read input, call a use case or announce through a port, and return. A hook knows only a
small flows port in `domain/ports.ts`; `cms.ts`, Payload's composition root, binds it to the use
cases and `data/adapter.ts` for each request, and the `data/` files it loads carry no `server-only`
(the owner's decision of 2026-12-12, #1809; Contact forms first, #1881). §3.2 of the record
gives the exact shape of each. A Next.js helper a use case calls itself, like `after()`, becomes a
kernel port it takes as an argument, with the adapter in `platform/service` passed by the entry
files and a double in the kernel's `testing/` (#1835).

## 6. Switch the rules on

Clear the area's entries from the [lint baseline](../../../docs/architecture/README.md#the-baseline)
(`npx eslint . --prune-suppressions` once its breaks are fixed), then add the area to
`PORTED_AREAS` in `scripts/architecture/vocabulary.mjs`, so CI refuses any baseline entry for it and
lint holds it to its rules with no exceptions, and extend `scripts/architecture/lint-ported.test.mjs`,
which proves a forbidden import fails. When lint objects, change the code, not the rule: an
exception would let the next change undo the work unseen. Run `npm run knowledge:map` again and put
the before and after counts, by rule, in the pull request. The exact ratchet (record 2.4) is not
built yet; once it is, remove the area's cleared connections from it in the same pull request.
Update the area's note in the same pull request, and add one entry to the area's own file in
[`0026-areas/`](../../../docs/architecture/decisions/0026-areas/README.md), never to the record
itself or another area's file, so refactors of different areas never edit the same lines (#1962).
Edit the record only when the model changes (a rule, a reason, a row of 3.1 or 3.2). Leave counts
out: the scan generates them into the catalog, and a typed count makes parallel pull requests
conflict (#1955).

## 7. Small pull requests

One step, one issue, one pull request, each green on its own, so each can be reviewed in one
sitting. Steps that build on an open one go on a native stack
([`stacked-prs`](../stacked-prs/SKILL.md)). The independent review follows
[`pr-review`](../pr-review/SKILL.md), which asks about any new connection to remove.

Some things stay Payload's on purpose: the admin screens, drafts and versions, access functions,
sign-in and the plugins (record §5, "Honest limits"). Reach them through our own interfaces rather
than rebuild them.
