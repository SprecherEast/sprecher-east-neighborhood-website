# Component set: shared components

Part of the [UI inventory](inventory.md) (#170), for epic #163.

To see every component and variant at once, run `npm run dev` and open `/dev/gallery`
(`src/app/(frontend)/dev/gallery/`, development only, #466).

> **Status: approved.** The owner approved this set on 2026-10-21, with the merges he asked for
> that day (fewer components, each composed from the others, never a second button). Components
> are built in the order below, each in its own issue under epic #163.

The set comes from the [element tables](inventory.md#the-files): every element maps to exactly one
component and variant ([coverage check](component-set-modules.md#coverage)). This page covers the
shared components; [component-set-modules.md](component-set-modules.md) covers the components that
belong to one business area, what isn't needed yet, and the coverage table.

## Rules every component follows

- **Where:** shared primitives in `src/platform/ui/`, the rich-text renderer in
  `src/platform/richtext/`, area components in a module's `ui/`
  ([architecture](../architecture/README.md#where-does-it-go)). One component per file, under 250
  lines.
- **Its own note, or its group's note:** the one home of this rule, checked by
  `scripts/knowledge-structure/ui-notes.test.mjs`. Every shared component is described by a `feature` note,
  its own or its group's (`src/platform/ui/<folder>/README.md`, one map entry per folder, never a row
  or paragraph in a shared file); a component of a split area (a chart's files, say) is described by that
  area's note, not the UI kit's. Adding a component adds its section to its group's note, or a new note when it belongs to no group, never a paragraph here or in the
  [UI kit](../../src/platform/ui/README.md) note. A parent's generated rule lists its folders and files
  one by one, so a new file is picked up when the rules are next built (session start, or
  `npm run agent-context -- --write`).
- **Variants with `cva`**, named by purpose (`primary`, `muted`), never by colour. Colours come
  from semantic tokens only ([rule 9](../architecture/README.md#dependency-rules)).
- **Plain typed props.** No component imports Payload; it gets `ImageRef`, `RichTextValue` or the
  module's own types. CMS links go through one `resolveLink()` mapper into a `ResolvedLink`
  (`href`, `label`, `external`, `appearance`; the type is in `src/platform/lib/content.ts`).
- **Proven libraries behind our API:** Radix for behaviour (select, checkbox, dialog),
  react-hook-form with Zod for forms (epic #163).
- **Composition over flags:** `Card` and `Field` are built from small parts; looks are variants,
  not booleans.
- **One implementation per element.** `Button` is the only thing that draws a button: a form's
  submit, a card's action, "Load more", a toast's action and the copy button all place a `Button`.
  `Link` only ever looks like text. A component that would differ from another only in a few
  classes becomes a variant of it instead.
- **Accessible by default:** focus ring, 44 px touch targets on phones, labels linked to controls,
  errors announced, `aria-current` on the current page.

Each component's behavior and its rules live in its own note, listed in the
[knowledge index](../knowledge/index.md) under the UI kit (made from the notes, so it is never edited
here). The page you are reading keeps what holds for every component. Which inventory element each
component covers is in the [coverage check](component-set-modules.md#coverage).

## Generated pages

Every component with its props, variants and the modules and routes that import it (built by
`npm run docs:generate`, not committed, #718):

- [actions](../reference/components/actions.md)
- [form fields](../reference/components/form-fields.md) and [switches](../reference/components/switches.md)
- [cards](../reference/components/cards.md), [display](../reference/components/display.md), [badges](../reference/components/badges.md), [sections and page headers](../reference/components/sections.md) and [media](../reference/components/media.md)
- [feedback and overlays](../reference/components/feedback.md)
- [navigation and page tools](../reference/components/navigation.md)
- [layout and page structure](../reference/components/layout.md)
- [rich text](../reference/components/rich-text.md) and [timelines](../reference/components/timelines.md) (`src/platform/richtext/`)

Each component's examples, the source of the showcase, are described in the
[Showcase note](../../src/platform/ui/showcase/README.md).

## How many, and what to build first

- **The shared components** are counted and listed in the [generated reference](../reference/components/README.md). The owner's review
  on 2026-10-21 cut nine of the first proposal's 32. Seven were merged: the four input components
  became parts of `Field`, `Heading` became variants of `Text`, `DetailHero` became
  `PageHeader · image`, and `Container` became `Section`'s `width`. Two moved into the one area
  that uses them (next point).
- **Kept in the one place that uses them,** under the rule "add a component when a second screen
  needs it" (#163): the loading placeholder is a style inside `SiteHeader`.
  The FAQ accordion moved to the shared `Disclosure`, described in its [note](../../src/platform/ui/disclosure/README.md).
- **Build order:** `Button` and `Link` (19 and 12 elements), then `Field` and `Form`, then `Card`,
  `Media`, `PageHeader` and `EmptyState`.

## Decided choices

Two parts of the set differed from rules already written down. Both are settled (#426):

1. **Card looks.** Kept as they were, with the card rules in [`ui-ux-design.md`](../guidelines/ui-ux-design.md#card-design); the decision is in the [cards and layout note](../../src/platform/ui/cards-layout/README.md).
2. **Plain props for blocks and heroes.** Decided from established practice, as the owner asked:
   [decision 0013](../architecture/decisions/0013-cms-content-through-mappers.md). Blocks and
   heroes take plain typed props, built by a `to…Props` mapper in the module's `data/`, and
   [rule 8](../architecture/README.md#dependency-rules) says so.
