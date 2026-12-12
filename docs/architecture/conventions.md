# Conventions

Rules that keep the code predictable. When code and this page disagree, fix one of them in the same
PR. Where things go is in the [architecture map](README.md).

## Naming

| Thing                    | Convention                                         | Examples                            |
| ------------------------ | -------------------------------------------------- | ----------------------------------- |
| Module and layer folders | lowercase, kebab-case                              | `src/modules/events/data/`          |
| React component file     | PascalCase, named after its one exported component | `EventCard.tsx`                     |
| Client component file    | `.client.tsx` suffix, starts with `'use client'`   | `EventsFeed.client.tsx`             |
| Other TypeScript file    | camelCase, named after what it holds               | `categories.ts`, `scope.ts`         |
| Test file                | same name plus `.test.ts`, next to the file        | `scope.test.ts`                     |
| Type or interface        | PascalCase noun, no `I` prefix                     | `EventSummary`, `HumanVerifier`     |
| Constant value           | UPPER_SNAKE_CASE                                   | `UPCOMING_EVENTS_PAGE_SIZE`         |
| Fixed list of options    | `as const` array plus a derived union type         | `EVENT_CATEGORIES`, `EventCategory` |

### Function names say what they do

| Prefix                | Meaning                                                     | Example                      |
| --------------------- | ----------------------------------------------------------- | ---------------------------- |
| `find…`               | Database query that returns a list or a page (may be empty) | `findEventPage(scope, page)` |
| `get…`                | One item by key, or `null`                                  | `getEventBySlug(slug)`       |
| `require…`            | Like `get…`, but throws or redirects when missing           | `requireUser()`              |
| `list…`               | A light list of keys for routing or sitemaps                | `listEventSlugs()`           |
| `is…`, `has…`, `can…` | Returns a boolean                                           | `isEventScope(value)`        |
| `parse…`              | Untrusted input to a typed value, or `null` when invalid    | `parsePageNumber(value)`     |
| `check…`              | Untrusted input to a named verdict (`'ok'` or what's wrong) | `checkSubmissionSize(rows)`  |
| `to…`                 | Converts one shape into another                             | `toEventSummary(doc)`        |
| `format…`             | Builds text for display                                     | `formatDateShort(timestamp)` |

### Types that cross a boundary

Data functions return the business area's own types, not Payload documents:

- `…Summary`: what a list or card needs (`EventSummary`).
- `…Detail`: what a detail page needs (`EventDetail`).

A `to…` mapper in `data/` builds them from Payload documents. When generated Payload types
(`@/payload-types`) may appear outside `data/` and `cms/` is set by rule 8 in the
[README](README.md#dependency-rules), with its exceptions.

## Entry files

- `index.ts` exports types and pure rules from `domain/`, nothing else. Any code may import it:
  the proxy (`src/proxy.ts`), client components and scripts get no React, Payload or server-only
  code with it.
- `server.ts` starts with `import 'server-only'` and re-exports the business area's use cases (from
  `application/`), its plain reads (straight from `data/`, #521) and the components pages render (from `ui/`).
- `actions.ts` starts with `'use server'` and exports server actions; each one validates its
  input and calls a use case or a plain `data/` read.
- `cms.ts` exports the area's collection and global configs, blocks and plugin options for
  `payload.config.ts`. Nothing it reaches may be server-only, because the Payload CLI loads it
  outside Next.js.
- Nothing outside a business area imports from its inner folders, and nothing inside it imports its own
  entry files, except that `ui/` may import its business area's `actions.ts` (server actions must live in a
  `'use server'` file). Any component that imports an `actions.ts` is exported from `server.ts`. If
  something is missing from an entry file, add it there.

## Interfaces and adapters

The model ([0026](decisions/0026-architecture-model.md), sections 1.4 and 4) calls an interface the
core owns a **port**, and code that implements or calls one an **adapter**: a driving adapter (a
page, a hook, a server action) calls the core; a driven adapter (Payload, SMTP, Turnstile) is called
by the core through a port. Name the port after the capability and the adapter after the provider:
`HumanVerifier`, `TurnstileVerifier`.

**Target.** Every area declares its ports in `domain/`, including for its own storage, and
`server.ts` binds each use case to its adapters (rule L4 and L12 in the record). The adapter goes
in an outer layer, never the core: `data/` for storage, `cms/` for a Payload hook, because the Payload CLI
loads hooks outside Next.js, where `server-only` code can't run. Once two areas use a port, the
port moves to the shared kernel (`lib/`) and the adapter to a folder of its own in platform
services (`HumanVerifier` and `platform/turnstile/`, used by `contact`, `accounts` and `verification`).

**Today** there are two ports: `HumanVerifier` (an outside service, the robot check; in the shared kernel, `platform/lib/`) and `ChartAdapter` (swappable chart libraries; in the design system, `platform/ui/chart/`). Ports in `domain/` are the target. Storage has none: use cases import
their own `data/` functions directly, and `server.ts` re-exports them
([decision 0002](decisions/0002-no-repository-layer.md), superseded in part by 0026). New code that
touches an outside service declares a port. As the team's working rule (not an owner decision), new
storage code follows the target when its area has begun it, and otherwise today's practice. Values that change between environments come from env
vars read in one place, never literals in code.

## One rule, one place

Every rule, list and query exists once and is imported everywhere it's needed. Before writing
logic, search for it. When the same logic appears a second time, move it to the right shared place
(the business area's `domain/` or `src/platform/`), test it there, and replace the copy in the same PR.

## Size

- Files: at most 250 lines, blank lines and comments excluded (ESLint `max-lines`, lowered from 300
  in #137). Data lists (for example a country list) and generated files are exempt.
- Functions: aim for under 50 lines. A long component usually hides a smaller component.

## Comments

- Explain _why_, not _what_. A comment that repeats the code goes stale.
- Exported functions get a one-line JSDoc that says what they return and any surprise (time zone,
  access rules, what `null` means).
- Link the issue when a comment records a decision or a workaround (`#118`).

## Errors and messages

- Visitors see short, fixed, friendly messages. Sign-in and password flows never reveal whether an
  account exists.
- Server logs say what failed and why, never passwords, tokens or what a visitor typed.
- Payload hooks reject with `APIError(message, status, null, true)`.

## Tests

- Unit-test every `domain/` rule, every guard, and every `to…` mapper.
- Don't test Payload, Next.js or styling.
- Tests are deterministic: fixed dates (`vi.useFakeTimers`), no network (`vi.stubGlobal('fetch', …)`),
  no database.
- `describe` names the function; each `it` reads as a sentence about behavior:
  `it('turns over at midnight in the site timezone')`.
- Run `npm test`. CI runs the same suite on every PR that changes code.
