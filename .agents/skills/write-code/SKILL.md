---
name: write-code
description: How to write, move or refactor code in this repo so it stays modular and easy to read — where it goes (group, business area and layer, by the architecture model), reusing what exists, Payload and established libraries before custom code, the dependency rules and how to read a lint or map finding, tests first, and small files. Use before writing or changing any code under src/, and when reviewing code.
---

# Write code the Sprecher East way

This is the owner's way of building the site, for every contributor, human or agent. The details
live in [`docs/architecture/`](../../../docs/architecture/README.md); this skill is the short path
through them. Read a reference file below only when the step needs it.

## What the owner asked for

Summary of the owner's direction (2026-10-20 and 2026-10-21, in the Claude Code sessions that
planned #127 and this skill):

- Follow domain-driven design and bounded contexts, and avoid anti-patterns such as modules
  referencing other modules.
- Make it easy to plug in different themes and CMS systems, with business logic and core code kept
  separate.
- Don't reinvent the wheel or overengineer.
- Keep things manageable, so a person can understand the site's structure from its folders alone.
- From the epics built on his requests (#127, #163): files under 250 lines, each rule
  and component written and tested once and reused, shared components instead of plain HTML
  elements.

Summary of the owner's direction (2026-10-22, Claude chat, #262): check native configuration and
features first, then an official plugin, then an open-source plugin. Write code only when none of
those exists.

## 1. Find what exists first

Before writing anything, search for it: this business area, then `src/platform/`. Then go down the
ladder: native Payload, Next.js and React features and config, official plugins, well-established
free open-source plugins, and only then our own code.
Record what each step found on the issue before writing custom code. How:
[`references/reuse.md`](references/reuse.md).

Read what the knowledge layer says about it too: the area's line in
[`docs/knowledge/index.md`](../../../docs/knowledge/index.md) and its note, and the generated page
in `docs/reference/` of any content type you touch. Not the whole area.

## 2. Put it in the right place

Use the names of the architecture model ([decision 0026](../../../docs/architecture/decisions/0026-architecture-model.md), written once for lint and the scanner
in [`scripts/architecture/model.mjs`](../../../scripts/architecture/model.mjs)) in code, notes and
PRs, so a finding, a note and a review mean the same thing. First read the
[system map](../../../docs/architecture/README.md#system-map): who uses the site and what runs.
Then place the code from the outside in:

1. **Group** ([record 1.2](../../../docs/architecture/decisions/0026-architecture-model.md#12-the-eight-groups-level-3)): most code is in a business area; a
   pure helper two areas share is the shared kernel; the UI kit and theme are the design system; an
   adapter to the CMS or an outside service is a platform service; routes, and where two areas
   meet, are the app shell.
2. **Business area** ([record 1.3](../../../docs/architecture/decisions/0026-architecture-model.md#13-the-nine-business-areas-bounded-contexts)): the one whose
   rules decide the outcome; the other only shows it.
3. **Layer or entry file**, by its ports-and-adapters role in
   [record 1.4](../../../docs/architecture/decisions/0026-architecture-model.md#14-the-five-layers-level-4-with-their-ports-and-adapters-role):
   the core (`domain/`, `application/`) holds the area's own rules and use cases, and the adapters
   around it (`data/`, `cms/`, `ui/`, the entry files) connect it to Payload, Next.js and React.
   Keeping the core free of those frameworks is what lets it move to another store or front end.

Most areas are not on their storage port yet: follow
[Interfaces and adapters](../../../docs/architecture/conventions.md#interfaces-and-adapters) for
which pattern new code uses. Every case is in the
[where does it go? table](../../../docs/architecture/README.md#where-does-it-go); a new feature, a
new area, two areas meeting, moving code: [`references/placement.md`](references/placement.md).
Moving an existing area onto its ports is a refactor of its own, with its own order of work:
[`refactor-to-ports`](../refactor-to-ports/SKILL.md).

## 3. Follow the dependency rules

The rules live in [record section 2](../../../docs/architecture/decisions/0026-architecture-model.md#2-dependency-rules), each with an id (G between groups, L
between layers, D for data) and a status (E enforced, B enforced with a baseline, P partly, N new).
Two checks apply them: `npm run lint` ([`eslint.boundaries.config.mjs`](../../../eslint.boundaries.config.mjs))
fails on what is enforced, in every area; the breaks a B rule had when it was switched on wait in
the [lint baseline](../../../docs/architecture/README.md#the-baseline), which only shrinks (fix one,
then run `npx eslint . --prune-suppressions`), and `npm run knowledge:map` lists every connection to remove with its rule, file
and replacement (the `findings` in the knowledge graph it builds, not committed). The map never fails;
its ratchet ([record 2.4](../../../docs/architecture/decisions/0026-architecture-model.md#24-how-they-are-enforced)) is not built yet, so the reviews ask about
each new connection to remove.

To read a finding:

1. **Find its rule id** (`L4`, `G6`). A lint message that names a README rule number maps to ids
   in the [rule ids table](../../../docs/architecture/README.md#dependency-rules).
2. **Read that row** in record section 2: what may depend on what, and why.
3. **Fix the code, not the check:** move the code where the row allows, or go through the entry
   file, use case or port it names; the finding's replacement says where it ends up. Never switch
   off a rule or widen an exception to pass, because it hides the break from everyone: if the
   rule looks wrong, say so on the issue.

A file you change may already have findings from before. Compare with the same
`npm run knowledge:map` run on `main`: only findings `main` lacks are yours to fix or explain, and
a file you only moved brings its old findings with it, which are not new. How many findings each
rule has is generated into the catalog, never typed into the record, so a change that clears some
leaves the record's counts alone and parallel pull requests don't conflict there (#1955). A step that changes what the
record's text says (a rule, a reason, or how section 3.2 describes a port) is one new file in
`0026-amendments/`, never a line added to the record; a count that fell or a row's status is not
one (#1962).

No check sees [rules 7 to 9](../../../docs/architecture/README.md#dependency-rules) fully, so check
them yourself: every Local API call sets `overrideAccess`, use cases return the area's own types,
and components use token classes, never colors.

## 4. Write the test first

For a rule, a guard or a mapper, write the failing test next to the file, then the code. Don't
test Payload, Next.js or styling. How: [`references/tests.md`](references/tests.md).

## 5. Keep it small and plain

- One responsibility per file and function; at most 250 lines per file, functions under about 50.
- Names follow the [conventions](../../../docs/architecture/conventions.md) and the
  [glossary](../../../docs/architecture/glossary.md), so the folder tree reads like the site.
- No abstraction before it pays. The ports the model asks for are the planned exception
  ([conventions](../../../docs/architecture/conventions.md#interfaces-and-adapters)).
- A component takes props for its variants (`cva`) instead of being copied; a second use moves
  it to `src/platform/ui/`. Use, configure or split a shared component as
  [the rule](../../../docs/guidelines/components-and-content.md#shared-components-use-configure-or-split)
  says.
- Use the shared primitives (`Button`, `Field`, `Form`, `Link`, `Media`), not raw `<button>`,
  `<input>` or `<img>`.
- Public pages first: follow
  [Fast by default](../../../docs/guidelines/development-ui.md#fast-by-default-public-pages-first)
  for rendering, queries, client JavaScript and images.

## Expert guidance for React and Next.js

The owner asked for established engineering practice over guesswork (2026-10-26, #424). For React
and Next.js code, also follow Vercel's official skills, vendored in this repo unchanged (MIT, a
`SOURCE.md` in each, #424):

- [`vercel-react-best-practices`](../vercel-react-best-practices/SKILL.md): data fetching, bundle
  size, server components and re-renders. Apply the CRITICAL and HIGH rules to every change.
- [`vercel-composition-patterns`](../vercel-composition-patterns/SKILL.md): component APIs.
  Use it for every shared component: explicit variants and compound parts, not boolean props.
- Next.js itself: the bundled docs in `node_modules/next/dist/docs/` for the version we run.

This repo's rules come first where they differ, and a rule that needs a new package goes through
the [package rules](../../../docs/guidelines/security.md#before-adding-any-new-package).

## 6. Before you hand it over

```bash
npx tsc --noEmit && npm run lint && npm test && npm run knip
```

**Documentation follows behavior** ([0019](../../../docs/architecture/decisions/0019-knowledge-layer.md)
§6). If what a visitor, an editor or an agent gets changed (a screen, a message, a field, access, a
hook, a route, an email, a job, a limit), update the note that describes it in this PR: the one
`docs/knowledge/map.json` names for the path, in the section the
[template](../../../docs/knowledge/note-template.md) names (the generated reference is built, not committed, and never counts). A path the
map doesn't list, and a new shared component, follow [the rules for them](../../../docs/guidelines/development-docs.md#documentation-follows-behavior)
and the [component rule](../../../docs/ui/component-set.md#rules-every-component-follows). If a content type changed, run `npm run docs:generate` to see its page (not committed). If behavior didn't change, the PR says `Behavior change: none` and why.

Fix new lint warnings in the files you touched, then run [`self-review`](../self-review/SKILL.md)
(and [`visual-design-review`](../visual-design-review/SKILL.md) when the page looks different).
