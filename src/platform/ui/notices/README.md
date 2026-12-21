---
name: 'Toast, alerts and progress'
type: feature
summary: 'toast, alert tones, dismissible notice, progress bar, page placeholder.'
aliases: ['toast', 'alert', 'progress', 'skeleton', 'placeholder']
relationships: []
---

# Toast, alerts and progress

The short notices and progress signals of the kit. Props, variants and where each is used: [feedback and overlays](../../../../docs/reference/components/feedback.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `Toast` takes the tones, colours and icons `Alert` defines once (`ALERT_TONE_CLASSES`, `ALERT_ICONS`); the version prompt is a `Toast` ([page behaviors](../page-behaviors/README.md)).

## Behaviors and events

- `Alert` has four tones: `info` is blue (`info` and `info-strong` theme tokens, #818), `success` green, `warning` amber and `error` red. Each is a 10% tint with its `-strong` text, checked at 4.5:1 in light and dark, and each has its own icon, so colour is never the only cue.
- **`Toast`** (#434, #1377) is a short notice, built on Radix Toast (`@radix-ui/react-toast`), which times the fade, waits while the reader points at it or has focus in it, announces it (politely, an error assertively) and handles Escape and swiping. It takes the Alert's four tones, their colours and their icons (`ALERT_TONE_CLASSES`, `ALERT_ICONS`, defined once in `Alert`); with no tone it keeps the neutral look. Its `ending` says how it goes: `fade` closes by itself after `durationMs` (5 seconds unless told otherwise) and also has a close button, `close` stays until the reader closes it, and `accept` stays until the reader presses its accept button (`acceptLabel`), the only way out, since Escape and a swipe are held back, for a notice the reader must have read. `onDismiss` says how it went (`fade`, `close` or `accept`) and the caller stops showing it. `placement` is `screen` (the bottom of the screen, as before), `above` (directly above the nearest `relative` container, touching its top edge) `panel` (inside that container, a little in from its top edge, smaller: tighter padding and smaller text) or `floor` (the bottom centre of the screen, 26 px up, a snug 10 by 16 px notice at 12.5 px that rises 20 px into place over 0.35 s with its opacity, still under a reader's wish for less movement; the system map's pin notice). A tone's icon is larger on a phone, where the small one cannot be told apart. It slides in and out with the theme's `toast-motion`, which a reader who asked for less movement never gets. Its test covers the tones, each ending, the pause, the announcements, the placements and axe; the gallery shows each.
- **`PagePlaceholder`** (#1966) is what a page built on each visit shows while its content loads (skeleton screens): muted blocks in the page's shape, pulsing gently, still for a reader who asked for less motion. `form` stands for a narrow form page and `list` for a header over a grid of cards. Screen readers hear one "Loading" (`role="status"`) and not the blocks. The route's `loading.tsx` places it: log in, sign up, forgot password and account (`form`) and search (`list`). It also lets Next.js prefetch those pages' shape ahead of a tap. The pages opened from an email link (reset password, verify account, confirm email) have none: they open from outside the site as a whole page load, where a placeholder adds nothing, and they keep their redirects as plain HTTP redirects. With a `loading.tsx`, a page's own redirect (account while signed out, log in while signed in) is sent after the placeholder as Next.js's in-page redirect, which also works without JavaScript. Its test covers the label, the motion and axe; the gallery, Storybook and the showcase show both shapes.
- **`ProgressBar`** (#939) shows how far along something is, as a native `<progress>` that screen readers read as a named bar (`label`), in two sizes (`sm`, `md`). The fill's width comes from the element's own value, not an inline style, and a `max` of 0 shows an empty bar. The caller always writes the numbers next to it ("3 of 8 done"), so the bar is never the only signal. Its test covers the clamping and axe; the gallery shows it.

## Shared pieces it uses

- Radix Toast (`@radix-ui/react-toast`); the theme's `toast-motion` and tone tokens.

## Rules and the tests that protect them

- **`ProgressBar` needs a `label` and clamps its value** (`ProgressBar.tsx`, #939); **`Alert` announces itself unless `live={false}`** (`Alert.tsx`).
- **Toasts sit under the sticky header in the page** and above everything at the screen's bottom (`Toast.client.tsx`, #1392; `Toast.client.test.tsx`). Each component's behavior and accessibility: its `*.test.tsx` beside it.

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- Tone names differ across the kit's tone variants: see the known gaps in the [UI kit](../README.md).
