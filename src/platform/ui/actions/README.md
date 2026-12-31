---
name: 'Buttons and links'
type: feature
summary: 'buttons, button row, links, skip link, text divider, brand logos, segmented control.'
aliases: ['button', 'link', 'buttons', 'button row', 'text divider', 'skip link']
relationships: []
---

# Buttons and links

How the kit draws every button and text link, and the small controls built from `Button`. Props, variants and where each is used: [actions](../../../../docs/reference/components/actions.md). The kit as a whole: [UI kit](../README.md). Build the reference with `npm run docs:generate`. In the showcase, the first `Button` example sets every variant and size (`Button.examples.tsx`).

## How the pieces link

- **Links:** `Button`, `Link`, a card's title link and the logo render through `AppLink` (`next/link` for routes, a plain `<a>` for any link with a `#` part: in the page so keyboard focus moves, and to another page, such as an article's tab, so the part is kept even when the open page is from an earlier release and the framework would load the next one without it, #1844). Every other route link is a `RouteLink`, so the page-move progress bar shows while its page loads ([page behaviors](../page-behaviors/README.md), #1966); a lint rule refuses a `next/link` import anywhere but `RouteLink.client.tsx` (`eslint.config.mjs`, type imports allowed, `AppLink.test.tsx`); `LinkButton` (`CMSLink.tsx`) turns a resolved CMS link into a `Button` (outline becomes `secondary`, `accent` stays orange, anything else `primary`).
- **Buttons of one decision:** `ButtonRow` stacks them on a phone and sets them in a row from the wider layout up, with one gap; `align="end"` right-aligns them (`ButtonRow.tsx`; `ButtonRow.test.tsx`, #1501).

## Behaviors and events

- **The skip link (L1)** is `Button · primary` with `href="#main"`, hidden until it has focus: it looks like a button, so it is one.
- **`Button · {appearance}` (B12).** The CMS link field stores `appearance` as `default` or `outline` (`src/platform/payload/link.ts:10`, `:14`). `default` maps to `Button · primary` and `outline` to `Button · secondary`. The high-impact hero and the CTA block ignore the field today and style their buttons by position (H2, H3, B14, B15).
- **`SegmentedControl`** (#1118) joins two or three short options into one small 36 px control with one border and divider lines, named by a label or a visible one; the picked option is filled with the accent and says so with `aria-pressed`, and each option is a `Button`. Its `size` is `default` (36 px) or `comfortable` (44 px tall below the desktop width, for a touch screen, #1463). It draws what it is given and keeps no state. Its test covers the group, the joined look, the callback and axe; the gallery shows two and three options. `Field` places it beside its box with `aside` (a short label on the line of the field's label, the control on the box's row), and `Card` has an `xs` padding for the compact cards of the whole-bill tab.
- **`ButtonRow`** (#1501) holds the buttons of one decision: stacked on a phone, side by side from the wider layout up, with the same gap and order everywhere (`align="end"` puts them at the right, as a dialog's are). The account offers, the passkey list and the connection approval use it. Its test covers the order, the layout classes and axe; the gallery shows both alignments.
- **`TextDivider`** (#1365) is a short line of words between two groups, with a rule on each side, such as "Or use your email and password" between the quick ways to log in and the form. The rules are decoration; screen readers read only the words, and colours are theme tokens. Its test covers the words, the hidden rules, tokens only and axe; the gallery shows it.
- **`Button` with `loading` ignores clicks but stays focusable** (`Button.tsx`, #939).

## Shared pieces it uses

- `Field` places `SegmentedControl` beside its box with `aside` ([form fields](../form-fields/README.md)); `Card` has an `xs` padding for the compact cards of the whole-bill tab ([cards and layout](../cards-layout/README.md)).

## Rules and the tests that protect them

- **`Logo`** (#741, #2152) is the site's name as its logo, and `LogoLink` the same as a link to the home page, 44 px tall on a phone and 36 px from `lg`: the site's header, mobile menu and footer use it, and the developer pages' header (#1531). Its words are its name for a screen reader (`Logo.tsx`; `Logo.test.tsx`).
- **`BrandLogo`** (#1365) is the mark of a way to sign in, placed as a `Button`'s `iconStart`: Google's own full-colour "G", kept exactly as Google supplies it, and the FIDO passkey icon (its amber tile, trimmed to its rounded corners with transparent corners, so it blends into a dark page; no outline, badge or white box). A brand's rules forbid recolouring, tinting, stretching, outlining or shading its mark, so a logo takes no colour, filter or shadow from the theme and is the one place literal logo colours are allowed (they are in the file, not in a class); light and dark use the same file. It takes no `className`, so it can't be tinted or resized from outside. It is drawn at a set height with its width following (`LOGO_HEIGHT`, 32 px for both: the passkey tile is the minimum FIDO's guidelines set, and the "G" matches it), so the proportions never change and, in the button's `lg` size (48 px), each has 8 px above and below, and as decoration (empty `alt`): the button's words, such as "Continue with Google", name it. A button holding one is `secondary`, `lg` and full width, so the ways in line up. Its test covers the file, the proportions, the empty `alt`, no colour classes and axe; the gallery shows it on its button in both themes.
- **A brand mark is never altered:** `BrandLogo` draws a provider's logo exactly as supplied, takes no class, and is the one place literal logo colours are allowed (`BrandLogo.tsx`, #1365; `BrandLogo.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
