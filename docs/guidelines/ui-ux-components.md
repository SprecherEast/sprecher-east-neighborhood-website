# UI/UX design: cards, buttons and motion

Part of the [UI/UX design guidelines](ui-ux-design.md), split by topic so a task loads only the part its files need. The principles every UI change meets (hierarchy, symmetry and alignment, accessibility, anti-patterns) are in [`ui-ux-design.md`](ui-ux-design.md); the rules here bind the same way.

## Card Design

Cards are the primary content container pattern. Build them with the `Card` component
([cards and layout note](../../src/platform/ui/cards-layout/README.md)), whose variants keep today's looks (the owner's
choice, 2026-10-26, Claude Code session, recorded on #426):

- **Variants**: `elevated` (`bg-card`, `border border-border`, `shadow-sm`) for content cards;
  `outline` (`bg-background` with the border) for form boxes; `muted` (`bg-surface` with the border)
  for panels inside a page; `tinted` (`bg-primary/10`, no border) for a sidebar box; `success`,
  `danger` and `neutral` (a tinted border and fill) for boxes that carry a tone, such as the outcomes
  of a decision fork (#517), always paired with an icon and words
- **Shadow only on `elevated`**: the other variants are flat. The border stays on `elevated`
  because shadows barely show in dark mode
- **Border radius**: `rounded-2xl` for every card variant (today's `rounded-lg` panels and compact
  cards move to it), `rounded-xl` for smaller elements, `rounded-lg` for buttons
- **Hover state**: one for every interactive card, the `Card`'s `interactive`:
  `hover:shadow-md motion-safe:hover:-translate-y-0.5 transition-all duration-200`. A card that
  isn't a link doesn't lift
- **Padding**: the `Card`'s `padding`: `md` (`p-6`) by default, `lg` (`p-6 md:p-8`) for spacious
  cards, `sm` (`p-4`) only for compact cards (a small event card, a stat), `none` when the card
  starts with a full-bleed image (`CardBody` pads). Today's `p-5` cards move to `p-6`
- **Image in card**: Full-bleed at top with `rounded-t-2xl`, or inset with `rounded-xl`

## Button Design

Three tiers of visual importance:

1. **Primary CTA**: `bg-primary-fill text-primary-foreground rounded-lg px-6 py-3 font-semibold hover:bg-primary-fill-hover transition-colors` (or the `Button` primary variant)
2. **Secondary CTA**: `border border-primary text-primary rounded-lg px-6 py-3 font-semibold hover:bg-primary/10 transition-colors`
3. **Tertiary/Ghost**: `text-primary font-semibold hover:underline`

**Rules:**

- Only one primary CTA per visible screen area
- Buttons must have minimum touch target of 44x44px (WCAG 2.5.8)
- Always include hover and focus states
- Icon + text buttons: icon on the left, `gap-2` between icon and label

## Animation and Transitions

- **Hover transitions**: `transition-all duration-200` or `transition-colors duration-200` — never longer than 300ms
- **No jarring animations**: Subtle transforms only (`hover:scale-[1.02]`, `hover:-translate-y-1`)
- **Reduced motion**: Respect `prefers-reduced-motion` — use `motion-safe:` prefix for animations
- **Page transitions**: Not needed — Next.js App Router handles navigation smoothly
- **Loading states**: Use skeleton screens (pulsing gray boxes) not spinners for content loading
