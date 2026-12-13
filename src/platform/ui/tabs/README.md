---
name: 'Tabs and page menu'
type: feature
summary: 'tabs with their own links, and the On this page menu.'
aliases: ['tabs', 'on this page']
relationships: []
---

# Tabs and page menu

The tab row, its links, and the "On this page" menu. Props, variants and where each is used: [navigation and page tools](../../../../docs/reference/components/navigation.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- A link to a heading inside a closed tab opens that tab first; `SectionTabs` ([Rich-text adapter](../../richtext/README.md)) uses `Tabs` for the content of an article's tabs.

## Behaviors and events

- **`Tabs`** (#661, #1112) is one row of plain, equal buttons above its panel: the same width (the row is shared out equally, two to four tabs) and height (at least 48 px), the label centred on one line, with a small gap between them, never joined to the panel, which keeps its own border. A quiet tab has a thin border and a muted label; the selected one has the primary border, a soft primary fill and a bolder label (with `aria-selected`), all from theme tokens, and every tab carries the same class string. A button holds a short label and, when screen readers need more, visually hidden text after it; the editor's label limit, not CSS, keeps a label short enough to fit. Its tests (`Tabs.look.test.tsx`, `Tabs.client.test.tsx`) cover the look, the links, the arrow keys and axe; the gallery shows two, three and four tabs. A link to anything inside a panel, such as a heading the page menu lists, opens that panel's tab and scrolls to it once it shows (`TabsContentLinks.client.test.tsx`, #1333); section tabs (`SectionTabs`, rich-text note) use it for the content of an article's tabs, and `Legend` `columns="fit"` lets its key ask its own width for its columns where a floated picture leaves it little room.

## Shared pieces it uses

- Radix Tabs; `theme/tabs.css` ([Theme](../../theme/README.md)).

## Rules and the tests that protect them

- **Every tab has a link of its own:** choosing one puts `#<anchor>` in the address (replacing history so Back leaves the page); a name repeated by a later tabbed block is numbered `-2`, `-3`; a link to a heading inside a closed tab opens that tab first; the named tab shows as soon as it arrives and no other tab shows first, before the page's code has loaded: a small plain script in the root layout's `<head>` marks the linked tabs `data-tab-open` as they arrive, and `theme/tabs.css` shows the tab it names (or the browser's `:target`, which alone came too late on a slow first load) (`Tabs.client.tsx`, `theme/TabLinkScript.tsx`, `theme/tabs.css`, #1097, #1309, #1333, #1844; `Tabs.client.test.tsx`, `TabsLinks.client.test.tsx`, `TabsContentLinks.client.test.tsx`, `theme/TabLinkScript.test.tsx`, and the slow-load end-to-end case).
- **The "On this page" menu needs at least 3 sections** and highlights the last heading above a reading line (`onThisPage.ts`, `OnThisPage.client.tsx`; `OnThisPage.client.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
