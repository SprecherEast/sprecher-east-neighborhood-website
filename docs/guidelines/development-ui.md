# Development: props, visual checks and speed

Part of the [development principles](development.md), split by topic so a task loads only the part its files need. The principles every code change meets (the ladder, SOLID, configuration, types, DRY, fixing what you touch, dependencies) are in [`development.md`](development.md); the rules here bind the same way.

## Prefer Props Over Re-Fetching

When a server component already has data that a child client component needs, pass it as a prop. Never have a client component re-fetch data that the server parent already resolved. This avoids duplicate API calls and keeps the data flow unidirectional.

```tsx
// GOOD — server passes data down
const { user } = await getMeUser(...)
<ChildForm userId={user.id} />

// BAD — client re-fetches what server already has
function ChildForm() {
  const { user } = useAuth() // fires another /api/users/me request
}
```

## Visual QA Is Mandatory for UI/UX Changes

Changes that touch CSS, Tailwind classes, HTML structure, or component markup that affects rendering **must** be visually verified before committing. Use Playwright (the Playwright MCP server, or a Playwright script) to screenshot affected pages at all 6 test viewports (see [`nextjs-tailwind.md`](nextjs-tailwind.md#responsive-design--6-viewport-testing) for the full viewport table and workflow, and the [`visual-design-review`](../../.agents/skills/visual-design-review/SKILL.md) skill). Skip for backend-only, config-only, or docs-only changes.

**Browser tests are due when a PR changes the UI** (the owner's rule, 2026-11-07, voice session, recorded on #868). The `End-to-end gate` job in CI decides with a file check and no model: a change to the UI kit or the rich-text renderer, the theme, styles or Tailwind config, a page or layout under `src/app/(frontend)/`, any module's `ui/` folder, or the Payload adapter kit's `site/` folder (the admin bar) counts (`uiChanges` in `scripts/ui-change.mjs`, run by `.github/scripts/e2e-gate.mjs`). So does a change to the code the suite walks through (the accounts, contact and verification modules, the Payload config, the seed files it imports) and to the tests, their workflow and the gate's own rules. Comment-only and formatting-only edits, unit tests and docs don't. The gate only decides; the result is the `End-to-end tests` check. That check always reports, since a skipped job counts as passing, and it passes only when every part of the tests passed or they aren't due. On a UI change the tests run, unless the description holds `End-to-end exemption: <reason>` (20+ characters, in "How to test"), which the independent reviewer checks against the diff like a `Behavior change: none` reason. A reviewer or author can ask for the tests on any PR with `End-to-end exemption: run`; nobody, model or person, can skip them without the written reason. About one trigger in ten may be a false alarm, which is accepted. A UI change the check missed is reported as a miss on the PR so the paths can be widened. `End-to-end tests` is not a required check yet; making it one is the owner's ruleset step.

Code that "builds without errors" but looks broken on mobile is a bug. The visual QA loop is: change → screenshot → inspect → fix → re-screenshot → commit.

## Fast By Default, Public Pages First

The public site should feel fast for a neighbor on a phone; the admin follows after it. Aim for
decent, not extreme: write code the sensible way, and do not go out of your way, add complexity or
delay a change to squeeze out more. These are principles. Budgets and automatic checks come from a
measured baseline, start as advisory (they report, they do not block), and tighten only when
measurements show they should.

- **Render once, serve many.** A public page is static or revalidated and refreshed on save
  through the existing revalidate hooks. Anything that forces a page to render on every request
  (cookies, headers, search params, draft mode) needs a reason.
- **Ask the database only for what the page shows:** `select`, a small `depth`, a `limit`, an
  index on what is filtered or sorted, no query inside a loop, and independent reads run together.
- **Ship less JavaScript.** Server components by default, client components as small leaves, heavy
  and rarely used UI loaded on demand, and no large library for a small job.
- **Images only through `Media`,** sized for where they show, with only the first visible image
  loading early.
- **Measure, don't guess.** A change that moves a measured number says why in the PR.
- **A mechanical check beats judgment.** Where a free, maintained tool can fail a pull request by
  itself, use it, and keep our own check for what no tool covers. A red check is fixed by making
  the page lighter, or by changing its budget in the same PR with the reason. While a check is
  advisory, a finding is read and answered in the PR, not fixed at any cost.

[`vercel-react-best-practices`](../../.agents/skills/vercel-react-best-practices/SKILL.md) is the
detailed reference for React and Next.js; this section says what is ours.
