---
name: 'Dialogs and menus'
type: feature
summary: 'dialog, route dialog, popover menu and header menu.'
aliases: ['dialog', 'nav menu', 'menu', 'popover menu']
relationships: []
---

# Dialogs and menus

The modal panels, the popover list of actions and the header menu item. Props, variants and where each is used: [feedback and overlays](../../../../docs/reference/components/feedback.md) and [navigation and page tools](../../../../docs/reference/components/navigation.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `NavMenu`'s wide-screen panel is a `PopoverMenu`, and so is the system map's folded breadcrumb (`developer/app/map/Breadcrumb.tsx`).
- `Zoom` and `MapEmbed` open a `Dialog` ([maps, figures and zoom](../maps-figures-zoom/README.md)); `NavMenu`'s stacked layout is the shared `Disclosure` ([Disclosure](../disclosure/README.md)).

## Behaviors and events

- **`NavMenu`** opens a header item's links by a press, never hover: a popover on a wide screen, `Disclosure`'s `nav` look in the mobile menu (`NavMenu.client.tsx`, #1237). `Dialog` is a full-screen sheet by default; `placement="drawer"` is a panel that slides in from the left edge over the dimmed page, at most 20rem wide, with a strip of the page always in view, for a menu (the developer site's, #1531); it does not slide under reduced motion. `onCloseFocus` lets a caller move focus elsewhere than the trigger as it closes; `RouteDialog` is an always-open dialog for an intercepted route whose close, back and Escape all call `router.back()` (`RouteDialog.client.tsx`, #946).
- **`PopoverMenu`** (#1738, `dialogs/PopoverMenu.client.tsx`) is the kit's one popover list: a trigger (any button) that opens a short list of actions or links when pressed, never on hover, each row a `PopoverMenuItem` that closes the list when pressed. It is Radix's popover: Escape closes it with focus back on the trigger, as does a press outside; `onCloseFocus` lets a caller move focus elsewhere when a pick removes the trigger. Its shape is a variant: `menu` (the header submenu's panel, 8 px under the trigger), `list` (the same panel for a list of any length, at most 20rem tall, which scrolls inside: the showcase's lists of files) or `glass` (`GLASS_SURFACE`, rounded like a floating tool panel, 16 px off so it clears a pill that holds the trigger). `inPlace` renders it where it is placed rather than at the end of the page, so it takes the surface tokens of what holds it. Its test covers opening, the ways of closing, both placements, the surfaces and axe; the gallery and its story show both surfaces.
- **`RouteDialog`** (#946) is a `Dialog` that is a page of its own: it opens over the page that led to it, and its close button, its back button and Escape all go back one step in the browser's history. It uses the `center` placement of `Dialog`, a panel over a dimmed page, where the default `sheet` fills the screen. Next.js intercepts the route for a click inside the site, and a direct visit or refresh shows the full page, so the address always works. Its test covers the three ways out and axe.
- **`NavMenu`** (#1237) is a header item that opens a menu of links when pressed, never on hover. It adds no behavior of its own (#1254): `dropdown`, on a wide screen, is the kit's `PopoverMenu` (Radix's popover), which closes on Escape with focus back on the label, a press elsewhere and a followed link; `stacked`, in the mobile menu, is the shared `Disclosure` in its `nav` look, whose links are plain links like the menu's others, so it works the same in Safari on a phone. Its test covers opening, each way of closing and axe; the gallery shows both layouts, and `e2e/headerMenu.spec.ts` taps through it on a phone.

## Shared pieces it uses

- Radix's dialog and popover; `next/navigation` for `RouteDialog`.

## Rules and the tests that protect them

- Each component's behavior and accessibility: its `*.test.tsx` beside it (`Dialog.client.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
