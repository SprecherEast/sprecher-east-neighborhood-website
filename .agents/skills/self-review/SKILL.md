---
name: self-review
description: Review and clean up your own change before opening or updating a pull request — reuse of existing helpers, code quality, efficiency, the repo's guidelines, whether the notes and docs still describe the behavior, and a visual design review for UI changes — then fix what it finds. Use when a change is done and before asking for the independent review.
---

# Self-review before a PR

The author's own pass over a change. It catches the easy things before the independent review
([`pr-review`](../pr-review/SKILL.md)), and doesn't replace it. Fix every finding that
breaches the [guard rails](../../../docs/guidelines/guard-rails.md) and every Critical and High
finding before opening the PR, then record the result in the PR's **Self-review** section.

## 1. Find the change

```bash
git diff <base>...HEAD   # <base>: origin/main, or the branch below for a stacked PR
git diff HEAD            # plus anything not committed yet
```

If there are no changes, review the files you edited in this session.

## 2. Review it

Give each review the full diff. If your tool can run sub-agents, run them in parallel, one
each; otherwise do them one after another.

### Reuse

1. Search for existing utilities and helpers that could replace new code: the shared folders in
   the [DRY search order](../../../docs/guidelines/development.md#dry--dont-repeat-yourself),
   and files next to the changed ones ([`write-code`](../write-code/SKILL.md) §1).
2. Flag any new function that duplicates an existing one, and name the one to use instead.
3. Flag inline logic an existing utility already covers: hand-rolled string or path handling,
   custom environment checks, ad-hoc type guards.

### Quality

1. **Redundant state**: state that duplicates other state, cached values that could be derived,
   effects that could be direct calls.
2. **Parameter sprawl**: new parameters added instead of generalizing or restructuring.
3. **Copy-paste with slight variation**: near-duplicates that should share one abstraction.
4. **Leaky abstractions**: internals exposed where the area's entry files should hide them.
5. **Stringly-typed code**: raw strings where a constant, a string union or a branded type
   already exists.
6. **Guidelines**: anything against [development](../../../docs/guidelines/development.md) or
   [security](../../../docs/guidelines/security.md).
7. **Component API**: a shared component or one meant for reuse follows
   [`vercel-composition-patterns`](../vercel-composition-patterns/SKILL.md) (explicit variants,
   compound parts, no boolean-prop modes), and the diff uses, configures or splits shared
   components as
   [the rule](../../../docs/guidelines/components-and-content.md#shared-components-use-configure-or-split)
   says.
8. **New connections to remove**: does the diff add an import, call or field that a
   [dependency rule](../../../docs/architecture/decisions/0026-architecture-model.md#2-dependency-rules) forbids? Lint sees only the enforced rules, so run
   `npm run knowledge:map` and compare the `findings` for the changed files with the same run on `main`: only ones `main` lacks are new
   ([`write-code`](../write-code/SKILL.md#3-follow-the-dependency-rules) §3). Fix each new one, or
   write in the Self-review its rule id and why it is allowed here.

### Efficiency

1. **Unnecessary work**: repeated computations, file reads or API calls; N+1 queries.
2. **Missed concurrency**: independent operations run one after another.
3. **Hot-path bloat**: new blocking work at startup or on every request or render.
4. **Existence checks before acting** (TOCTOU): do the operation and handle the error instead.
5. **Memory**: unbounded structures, missing cleanup, listener leaks.
6. **Overly broad operations**: reading or loading everything when a part is enough.
7. **React and Next.js**: React and Next.js code is checked against the CRITICAL and HIGH rules of
   [`vercel-react-best-practices`](../vercel-react-best-practices/SKILL.md) (waterfalls, bundle
   size, server-side work, data sent to client components).
8. **Public pages stay fast:** a change to a public page, a query or what ships to the browser
   follows [Fast by default](../../../docs/guidelines/development-ui.md#fast-by-default-public-pages-first),
   and a number it moves is explained in the PR.

### Visual design

Only when the diff touches CSS, Tailwind classes, HTML structure, component markup or image
treatment: follow [`visual-design-review`](../visual-design-review/SKILL.md), and check the
changed UI files against
[`vercel-web-interface-guidelines`](../vercel-web-interface-guidelines/SKILL.md).

### Links

Check every link a neighbor can follow that the diff adds or edits (in a page, a component, seed
or content, an email). This is the first of the
[two checks every link gets](../../../docs/guidelines/content-marketing.md#every-link-lands-where-its-text-promises),
because a link that loads but opens a general page instead of what its words promise still fails
the neighbor.

1. Run `npx tsx scripts/link-check.mjs <url>...` on each link; it reports the status and flags a
   redirect to a different page. Fix a broken link and look at every flagged one.
2. Open each link and read the page against the link's words and its sentence: an "apply" link
   opens the form, a named document opens that document. Fix one that lands on a general, index,
   search or unrelated page, or point it at the section's anchor.
3. Write in the Self-review which links you opened and where each landed, so the reviewer can
   re-check them independently.

### Knowledge

1. List what a visitor, an editor or an agent would now see or get differently
   ([what counts](../../../docs/architecture/decisions/0019-knowledge-layer.md)): screens,
   messages, fields, access, hooks, routes, emails, jobs, limits.
2. For each, find the sentence in the note that describes it (`docs/knowledge/map.json` names it)
   (the generated pages in `docs/reference/` are built, not committed, and never count); for a path the map doesn't list, follow
   [the rule for it](../../../docs/guidelines/development-docs.md#documentation-follows-behavior); a new shared component
   needs its note ([the component rule](../../../docs/ui/component-set.md#rules-every-component-follows)). No sentence describes a change: update the note or doc in this PR. Run `npm run docs:generate` to read a content type's page.
3. Nothing changed? Check the PR's `Behavior change: none` reason is true of the diff ([how to decide](../../../docs/guidelines/development-docs.md#documentation-follows-behavior)).
4. A change to `docs/knowledge/map.json` can drop a module from the check: say why in the PR.
5. Run `npm run knowledge:check -- --body-file <your draft description>` on the committed diff. It applies the rule CI applies, so a missing note shows now and not after the pull request opens. Fix what it reports; a pass here is advisory and CI decides, and is not a reason to skip step 3. Compare against the pull request's real base after fetching it (`--base`), which for a pull request in a stack is the pull request below.
6. Read the diff against each note it maps to, and flag only a claim in the note that the diff makes false, with the sentence and the line that contradicts it. Nothing to update is a valid answer: do not rewrite a note that is still true, or touch a note only because the folder changed. Beyond what steps 1 and 2 require, do not add detail the note did not carry. This read is not a CI check and does not fail the pull request on its own, but a note the diff makes false still breaches guard rail 9: fix it in this pull request.

## 3. Fix

Collect the findings and fix each one. Only a false positive may be noted and left. A guard-rail breach
is never "not worth doing": fix it. Then say briefly what you fixed, or that the change was already clean.
