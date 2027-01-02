---
name: 'Rich-text adapter'
type: platform-area
summary: 'article text, blocks, Markdown tags.'
aliases: ['rich text', 'editorial blocks', 'article text']
relationships: []
---

# Rich-text adapter and the editorial blocks

The Rich-text adapter of the Platform services group in the [architecture model](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.6): how an article's text is drawn, the blocks an editor can put inside it (banner, code, media and the editorial blocks: timeline, steps, key facts, outcome fork, diagram key, figure, chart, fact tabs, section tabs), the limits those share, and how agents write three of them as Markdown tags. In the CMS: the Lexical editor of posts and events (posts offer every block, events the same without code); not in the CMS: the renderers and the Markdown tags. [News](../../modules/news/README.md) and [Events](../../modules/events/README.md) use it; [Directory](../../modules/directory/README.md) draws FAQ answers with it; page-builder blocks are in [Site pages](../../modules/site/README.md). The tax-bill panel inside a fact tab has its own note: [Whole tax bill](editorial/README.md). Props: [rich-text components](../../../docs/reference/components/rich-text.md) (build it with `npm run docs:generate`); fields: [content types](../../../docs/reference/content-types/README.md).

## How the pieces link

- **Written once:** a block's size limit is never a literal in its config; limits of key facts, timeline, fact tabs, section tabs and the tax-bill block (`BILL_SHARE_LIMITS`, see [Whole tax bill](editorial/README.md)) are in `editorial/editorialLimits.ts` (a chart's are `CHART_LIMITS` in `src/platform/lib/chart/spec.ts`), and block slugs in `editorial/blockTypes.ts`; the configs, the Markdown tags and the article-width rule all read them.
- **Stored block to plain props:** each `editorial/<block>.ts` maps stored fields to what the renderer draws and drops items without a heading, title or value (decision 0013); `editorial/chart.ts` maps both ways between stored rows and `ChartSpec`.
- **Markdown tags for agents:** `<Chart … />` and `<FactTabs … />` are written and read with one escaping (`editorial/editorialTag.ts`, `chartMarkdown.ts`, `factTabsMarkdown.ts`); `<SectionTabs>` holds one `<Tab label="…">` per tab (`sectionTabsMarkdown.ts`); a tax bill's years travel in `<FactTabs>` with their rates and sources (#2285). [AI agent access](../../modules/agents/README.md) suggestions use them.
- **Headings and anchors:** the heading id and the "On this page" menu both read `headingAnchors.ts`, so they match; a document's first heading becomes a hero title (`splitHeadingFromBody.ts`, used by `src/modules/site/ui/PageHero.tsx`).
- **The one reader of rich text:** the core carries rich text as the kernel's opaque `RichTextValue`; `lexicalTree.ts` is where this adapter reads it as the Lexical document it is (`toEditorState`, `lexicalRoot`, `withRootChildren`, and `countNodes`, the one walk that counts matching nodes, inside section tabs too when given `nodesWithin`, as the Markdown writer does, #2041), and a stored field nested in a block becomes one through the [Payload adapter kit](../payload/README.md)'s `toRichTextValue`. `RichText` also takes a document as Payload stores it, for a block that still takes its generated type, such as the banner's content (#1697).
- **Renderers are passed in by the caller,** so `RichText.tsx` imports no block and a block can hold rich text without an import cycle (#135); post and event pages pass `richTextBlocks.tsx`, and their CMS configs (`src/modules/news/cms/posts.ts`, `src/modules/events/cms/events.ts`) pass the block lists (`blockConfigs.ts`).
- **Libraries doing real work:** `@payloadcms/richtext-lexical` (editor and tree), `prism-react-renderer` (code blocks, imported only by `Code.client.tsx`, which only its lazy entry loads); chart drawing and the menu are in the [UI kit](../ui/README.md); colours are [Theme](../theme/README.md) tokens.

## Behaviors and events

- **Text keeps the reading width;** an article holding key facts, fact tabs, section tabs or an outcome fork fills the column (`articleColumn.ts`, #774). With a picture the text flows beside it and a post that opens with such a block draws that first, then the picture, then the text (`RichText.tsx`, `splitLeadingWideBlocks`, #816, #1023).
- **The "On this page" menu appears from three sections;** only h2 and h3 count, headings inside blocks get no anchor (except those in a section tab's content), and a repeated heading gets `-2`, `-3` (`articleToc.tsx`, `src/platform/ui/onThisPage.ts`, #574).
- **A link to a page or post resolves to its site address;** one with nowhere to go shows as plain text (`RichText.tsx`, #215).
- **A banner can be closed by the visitor** and hidden after its end time (`BannerBlock.tsx`); the media block has `section` and `inline` placements (`MediaBlock.tsx`, #541).
- **Section tabs** (#1333) split an article into two to four tabs, each a label (at most `SECTION_TABS_LIMITS.label`) and its own rich-text field, drawn on the server so with scripting off the tabs show one after another (`editorial/SectionTabs.tsx`, `SectionTabsBlock.tsx`). **Fact tabs** show a heading, the figure and how sure we are, then charts, timeline, definition and pictures (`editorial/FactTabs.tsx`, `FactCard.tsx`).
- **A timeline's dates can be read as days** (#2284): `timelineEntriesIn` finds every timeline in a text, those inside tabs included, and `daysOfLabel` turns a date as the editor typed it ("Jan 12", "Spring 2027") into the day to look and the last day it covers, by the day the item was added or published (`timelineDatesFrom`), or `null` when it can't (`editorial/timelinesIn.ts`, `editorial/timelineDates.ts` and their tests).
- **A timeline moves with the calendar by itself** (#2291): `marksOn` works out each milestone's mark from today in the site's time zone. A last day that is over reads "Past" (never "Done": a day being over doesn't show it happened), the first dated one left is "Next up" and the rest "Later"; one that began with no end named ("After Jan 12"), or is under way while something else comes before it ends, has no badge. Two dates in one label are read as a range only when they are joined as one ("Jan 4 – Jan 18"); otherwise ("Feb 9 (was Jan 5)") the label has no readable date. Done, cancelled and moved are the editor's word and never change; "Depends" stays until its day is over; a date that can't be read keeps the editor's word, except that one marked "Next up" gives way to a dated one before it, since a timeline has at most one. Each timeline is worked out on its own, so two tabs can each have a "Next up". A page is kept between visits, so the browser works the marks out again from the day it is there (`useSiteDay`, `src/platform/ui/siteDay.client.ts`), never going back before the day the page was built; with scripting off a mark is as old as the kept page. The dates are read from `RichText`'s `published` day, which a page with timelines passes; without it every milestone keeps the editor's word.
- **Plain text for structured data** blocks separated by a blank line (`toPlainText.ts`).
- **A code block's highlighter loads only on a page that shows one** (#2038, [decision 0028](../../../docs/architecture/decisions/0028-load-heavy-client-parts-where-used.md)): `CodeBlock.tsx` draws the lazy entry `Code.lazy.client.tsx`, which loads `Code.client.tsx` (and `prism-react-renderer`) with `next/dynamic`, server render on, so a page with a code block preloads the highlighter and a page without one never fetches it. The entry draws the frame, the rows and the copy button; the highlighter only colours the lines. Until it arrives the rows show the same code plain (split as it splits them, `codeLines.ts`), so nothing below the block moves, and the copy button works meanwhile; the server sends the highlighted rows too, swapped in by a script, so with scripting off the code shows plain. If the highlighter never arrives, the plain rows and the copy button stay, for visitors and crawlers alike (a React error boundary around the highlighted rows only), not the error page.

## Shared pieces it uses

- The kit (`Tabs`, `Figure`, `Disclosure`, `Chart`), `src/platform/lib` (chart spec, `billShare`) and `src/platform/payload` (editor config); the generated `@/payload-types`.

## Rules and the tests that protect them

- **A chart that fails its rules is left out of the page and logged,** never breaking the article; the editor refuses it on save and each reason shows under its field (`richTextBlocks.tsx`, `editorial/chartValidate.ts`; `editorial/chartValidate.test.ts`, `src/payload.config.chartBlock.test.ts`).
- **A tag that breaks its block's rules is refused with the reasons,** and text with quotes, braces or backslashes reads back unchanged; a section tabs block needs two to four tabs, no empty tab and no tabs inside a tab, and cannot be published otherwise (`chartMarkdown.test.ts`, `factTabsMarkdown.test.ts`, `src/payload.config.factTabsMarkdown.test.ts`, `src/payload.config.sectionTabsMarkdown.test.ts`, `src/payload.config.sectionTabs.test.ts`).
- **A fact tab's label stops at one short limit** so it fits its button down to 320 px; labels already stored are not changed (`FACT_TABS_LIMITS.label`, #1112; `src/payload.config.factTabs.test.ts`).
- **A timeline has at most one "Next up" milestone,** as an editor saves it and as a reader sees it, and a mark is never shown by colour alone (`editorial/timelineBlockConfig.ts`, `timelineStatus.ts`, `timelineMarks.ts`; `timelineBlockConfig.test.ts`, `timelineMarks.test.ts`, `Timeline.test.tsx`).
- **No timeline shows yesterday's marks,** in any visitor's time zone, in a kept page or inside a tab (`e2e/timelineMarks.spec.ts`).
- **List blocks count rows the way Admin sends them:** a number during form building is the count, on a real save it is no rows; a field of only spaces is empty (`editorial/rowCount.ts`, `editorial/filledText.ts`, #676; `src/payload.config.rowCounts.test.ts`).
- **The code block's placeholder has the highlighted block's rows,** empty lines included, and the highlighter's chunk is fetched only where a code block shows, without anything moving while it arrives, on a phone too; the code copies before it arrives, and stays plain and copyable if it fails to load (`Code.lazy.client.test.tsx`, `codeLines.test.ts`, `e2e/codeBlockLazy.spec.ts`).
- **Every fact tab and heading has a link of its own** (`editorial/tabAnchors.ts`, #1097); article width: `articleColumn.test.ts`; menu and ids: `articleToc.test.tsx`, `headingAnchors.test.ts`; title split: `splitHeadingFromBody.test.ts`; block lists and renderers: `RichText.test.tsx`, `richTextBlocks.test.tsx`, `src/payload.config.test.ts`.

## Boundaries

- **May rely on:** the UI kit, the [Shared kernel](../lib/README.md) (`documentHref`), the [Payload adapter kit](../payload/README.md) (the editor config), Payload's Lexical editor and the generated `@/payload-types`. It may know Payload: it is one of the three platform services allowed to import Payload packages (G8). The model is [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2, §2.1).
- **Must not rely on:** any business area or the app shell (lint enforces it). Business areas use it only where they compose it, and the UI kit must not depend on it: rich text builds on the UI kit, not the other way round.
- **To remove** (planned, 0026 §3.1, items by number): the block schemas and the block renderers sharing one folder, so renderers can take plain props and the schemas move to the Payload adapter kit (26); `lexicalNodes.ts` in the kernel, which belongs here (3).

## Decisions

[0013](../../../docs/architecture/decisions/0013-cms-content-through-mappers.md) (plain props from mappers), [0028](../../../docs/architecture/decisions/0028-load-heavy-client-parts-where-used.md) (the code block's highlighter behind a lazy entry), epic #506 (explainer blocks), #640 and #664 (Markdown tags).

## Known gaps

- #676: steps, outcome fork and diagram key accept a number in place of their list.
- Limits of steps, outcome fork and diagram key are literals in their configs, not in `editorial/editorialLimits.ts` (#843).
- The code block is available to posts but no repository content uses it.
