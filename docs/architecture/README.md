# Architecture

How the Sprecher East website's code is organized, and where new code goes. This is the map for
people and AI agents alike. The rules for _how_ changes are made (issue, PR, review, merge) are in
[`AGENTS.md`](../../AGENTS.md).

The model behind this page (the groups, the layers, the rule ids and the labels) is the decision
record [0026](decisions/0026-architecture-model.md). This page applies it; the record is the one
home of the model, so read it for the reasons and the full tables. Each area's changes and
progress since are in its own file under [0026-areas](decisions/0026-areas/README.md).

## System map

Read this before placing code: who uses the site, what it talks to, and what runs. It draws the
record's level 1 and level 2 tables ([1.1](decisions/0026-architecture-model.md#11-zoom-levels-c4)),
which stay the one home: change the record first, then the drawing. The diagrams are flowcharts
because Mermaid's C4 syntax is still experimental and lays out poorly on GitHub.

**Level 1, system context:** the people and the outside systems.

```mermaid
flowchart LR
  readers(["Neighbors<br/>read the site"])
  residents(["Residents<br/>with an account"])
  editors(["Editors and admins"])
  agents(["AI agents<br/>over MCP"])
  developers(["Developers"])
  site["Sprecher East website"]
  github["GitHub"]
  turnstile["Cloudflare Turnstile"]
  smtp["SMTP mail provider"]
  google["Google sign-in"]
  forum["Neighborhood forum"]

  readers & residents & editors & agents --> site
  developers -->|"build and ship"| site
  site -->|"Roadmap reads the plan"| github
  site -->|"robot check"| turnstile
  site -->|"sends email"| smtp
  site -->|"sign-in"| google
  site -.->|"links to"| forum
```

**Level 2, containers:** what runs. The web application is one deployable unit, a modular
monolith; the groups and areas below are its parts.

```mermaid
flowchart LR
  people(["People and AI agents"])
  proxy["Reverse proxy<br/>Caddy · ops/caddy*"]
  web["Web application<br/>Next.js with Payload inside · src/"]
  db[("Database and uploads<br/>SQLite, media on disk")]
  analytics["Analytics<br/>Umami, self-hosted"]
  devsite["Developer site<br/>system map, showcase · developer/"]
  pipeline["Intelligence pipeline<br/>scheduled AI agent runs · intelligence/"]
  ci["CI and deploy<br/>GitHub Actions, server scripts"]
  outside["Outside systems<br/>level 1"]

  people -->|HTTPS| proxy
  proxy --> web
  proxy --> analytics
  proxy --> devsite
  web --> db
  web --> outside
  pipeline -->|"suggests drafts over MCP"| web
  ci -->|"tests, builds, deploys"| web
```

## The eight groups

The top level of the site, as the record's section 1.2 defines it:

1. **Business areas**: what the site does for neighbors, nine bounded contexts under `src/modules/`.
2. **App shell**: routes and the two composition roots (`src/app`, `payload.config.ts`).
3. **Shared kernel**: small pure types and helpers every area shares (`src/platform/lib`).
4. **Design system**: the UI kit and the theme.
5. **Platform services**: our adapters to the CMS and to outside services.
6. **External systems and libraries**: what we do not own (Payload, Next.js, React, npm packages).
7. **Governance**: what we have agreed (decision records, guidelines, agent rules).
8. **Delivery**: who does the work and how it ships (agent skills, AI agents, role guides, process
   documents, CI workflows, scheduled tasks).

Governance and Delivery replace the old "How we work" group. Which folder belongs to which group is
the record's section 1.6; [`code-map.md`](../project/code-map.md) lists the tree by group.

## The shape: a modular monolith

One Next.js app with Payload CMS inside it, organized **by business area**, each
layered inside. Payload is the storage and the admin screens; the site's own code decides what the
data means and how it's shown.

```mermaid
flowchart TD
  app["src/app — routes and composition only<br/>thin pages, route handlers, layouts"]
  config["payload.config.ts"]
  subgraph modules["src/modules — one folder per business area"]
    events[events]
    news[news]
    contact[contact]
    accounts[accounts]
    agents[agents]
    directory[directory]
    site[site]
    verification[verification]
    roadmap[roadmap]
  end
  platform["src/platform — cross-cutting<br/>Payload setup, role checks, email, UI kit, rich text, dates, URLs, SEO"]
  payload[("Payload CMS<br/>Local API · admin · SQLite")]

  app -->|"composes business areas through their entry files"| modules
  app -->|"layouts, providers, UI kit"| platform
  config -->|"composes each cms.ts"| modules
  modules --> platform
  modules -->|"data/ and cms/ only"| payload
  platform --> payload
```

Why this shape: Next.js recommends a dedicated, server-only Data Access Layer for new projects
([Next.js data security](https://nextjs.org/docs/app/guides/data-security)), and a layered app that
grows should split its top level "into domain oriented modules which are internally layered"
([Fowler](https://martinfowler.com/bliki/PresentationDomainDataLayering.html)). Decision record:
[0001](decisions/0001-modular-monolith.md).

## Business areas

| Business area  | Owns                                                                                      | Payload collections and globals                                                                                       | Routes                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `events`       | Event listings, the "upcoming" rule, event types, the "this week" block, calendar         | `events`                                                                                                              | `/events`, `/events/category/[category]`, `/events/[slug]`, sitemap entries, a CMS block   |
| `news`         | Posts, categories, authors, search, related and recent posts, the "top issues" block      | `posts`, `categories`, `search`                                                                                       | `/posts`, `/posts/[slug]`, `/search`, sitemap entries, a CMS block                         |
| `contact`      | Public form safeguards, the robot check, form-email rules                                 | `forms`, `form-submissions` (plugin)                                                                                  | the form block on CMS pages                                                                |
| `accounts`     | Who is signed in, sign-up and verification, sign-in and password flows, the role field    | `users`                                                                                                               | `/login`, `/account`, `/forgot-password`, `/reset-password`, `/sign-up`, `/verify-account` |
| `directory`    | FAQ, local resources, team members                                                        | `faq`, `resources`, `team-members`                                                                                    | `/faq`, `/resources/<group>`                                                               |
| `site`         | CMS pages, page-builder blocks, heroes, header, footer, redirects                         | `pages`, `redirects`, globals `header`, `footer`                                                                      | `/[slug]`, home, sitemap entries                                                           |
| `agents`       | Agent access over MCP (keys, OAuth sign-in, limits, what the model sees), the run history | `agent-runs`, `agent-review-items`, `agent-reviews`, `oauth-clients`, `oauth-tokens`, `payload-mcp-api-keys` (plugin) | `/api/mcp` (plugin), `/oauth/authorize`, `/oauth/token`, `/.well-known/oauth-*`            |
| `verification` | Confirming an email by link: the token, its expiry, the limits, the emails                | `email-confirmations`                                                                                                 | `/confirm-email`                                                                           |
| `roadmap`      | The public plan: milestones, epics and issues read from GitHub, what is screened out      | (none: reads GitHub over REST)                                                                                        | `/roadmap`, `/roadmap/[number]`                                                            |
| `comments`     | Resident comments (planned; no folder yet)                                                | (future)                                                                                                              | (future)                                                                                   |

`src/platform/` holds what every business area uses, and imports no business area:

- `lib/` (the Shared kernel): pure helpers for dates, text, URLs, the message catalog and shared content types; no
  framework, so the domain may use them (target: a few files still import Payload, rule G6).
- `payload/` (the Payload adapter kit): role checks and access functions (every business area uses them), the `media` uploads
  collection, the CMS link field (`link()`, used by site's and news's blocks) and `resolveLink()`, the default rich-text editor (`defaultLexical`), the `populatePublishedAt` hook and
  the admin dashboard components. Plugin setup is composed in `payload.config.ts`, because each
  business area brings its own options. Also the retention queue and schedule (`retentionJobs.ts`) that
  the Contact forms and Email verification retention tasks share (#274), and the job runners the app
  starts (`jobRunners.ts`: retention, scheduled publishing and the agents' publisher, #141, #1976),
  with `stuckJobs.ts` queuing a stuck job of a scheduled queue again.
- `ui/` (the Design system's UI kit): primitives (`Button`, `Input`, `Media`, `Link`) with their variants, and
  `ConfirmedEmailContext`: the address the confirm page just confirmed, which `verification`
  provides to the slot `accounts` fills with its account offer (#187).
- `theme/` (the Design system's theme): light and dark mode (the theme providers, `InitTheme`, `ThemeSelector`), the token
  contract (`tokens.ts`) and its Tailwind mapping (#146), and the theme options (#409): what a theme
  sets beyond tokens (`options.ts`, with defaults), the registry of themes and the active one
  (`registry.ts`), and the decoration slot the layout renders (`ThemeDecoration`,
  `decorations.css`), as [decision 0012](decisions/0012-runtime-themes.md) sets out.
- `richtext/` (the Rich-text adapter): the `RichText` renderer and the blocks that can sit inside rich text (banner, code
  and media; only a post's content offers them). Pages reuse the media block from here.
  `richTextToPlainText` turns rich text into plain text (Payload's converter) for JSON-LD.
- `turnstile/` (a Platform service): the robot check (decision 0003), the widget and the server verifier, used by the
  contact form and sign-up; its interface `HumanVerifier` is in `lib/`.
- `service/` (runs a failing-safe server call and logs it, #521), `email/`, `analytics/` and `seo/`, also Platform services.

Routes that serve no single area (`/api/version`, draft preview under `/next/`, the seed route)
belong to the App shell (`src/app`); `app/(payload)/` is Payload's generated admin and API, a
Platform service. `app/sitemap.ts` (`/sitemap.xml`, Next.js's native sitemap) and `app/robots.ts`
compose the pages, posts and events business areas' slug lists.

## Inside a business area

```text
src/modules/events/
  index.ts      types and pure rules only: safe for the proxy, client components and scripts
  server.ts     server-only entry: re-exports use cases, plain `data/` reads and the components pages render
  actions.ts    server actions ("Load more"); each validates its input and calls a use case or a plain `data/` read
  cms.ts        Payload entry: collection and global configs, blocks, plugin setup for this area
  domain/       types (DTOs included) and rules in plain TypeScript; unit-tested
  application/    findUpcomingEvents: who is asking, load, apply rules, return DTOs; none for a plain read
  data/         Local API queries; map documents to the domain's types
  cms/          collection config, fields, hooks, plugin options, admin components (RowLabel)
  ui/           React components, headless hooks (useEventFilters), and a browser client for
                Payload's REST endpoints if the business area needs one (ui/api.ts)
```

Entry files are for code outside the business area. Inside it, import the folder you need directly, so
the entry files never import each other. The one exception: `ui/` may import its own business area's
`actions.ts`, because server actions must live in a `'use server'` file (the "Load more" feeds).
`index.ts` exports only types and pure rules from `domain/`, and the area's page addresses from its
address file, so importing it never pulls in React, Payload or server-only code; lint forbids it
from re-exporting `ui/`. The address file (`paths.ts`, beside the entry files, rule L11, #1981)
holds the addresses of the area's own pages as constants and pure string helpers and imports
nothing: a page address is a fact about this site's screens, so `ui/`, `data/`, `cms/` and the
entry files import it, and `domain/` and `application/` never do (lint refuses both). Only Accounts
has one today. The components pages render are exported from `server.ts`. If a client component
outside the business area ever needs one of its components, add a client-safe entry for them then.

A business area only has the folders it needs. Tests sit next to the file they test (`categories.test.ts`).

## Layers: the core stays still, the edges can change

The site's core idea (what an event is, which categories it can have, who may see a draft) is plain
TypeScript in the middle. Payload, Next.js, outside services and the look sit around it, so each
can be upgraded or replaced without rewriting the core.

| Layer or entry file (record 1.4) | Where          | Role                                                                                                         |
| -------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------ |
| Domain rules                     | `domain/`      | Core: types and rules. Ports in `domain/` are the target; today's two ports sit elsewhere (see **Today**).   |
| Entry: contract                  | `index.ts`     | Core: the area's published language, types and pure rules from `domain/`, safe anywhere.                     |
| Address file                     | `paths.ts`     | Adapter: the area's page addresses, importing nothing; `index.ts` publishes them, the core never reads them. |
| Application layer                | `application/` | Core: its files are use cases; who asks, apply rules, return our own types (target: load through a port).    |
| Data access                      | `data/`        | Driven adapter and anticorruption layer: Payload documents become our types.                                 |
| CMS schema                       | `cms/`         | Adapter: collection config (storage side), hooks, endpoints, MCP tools.                                      |
| Entry: CMS registration          | `cms.ts`       | Wiring: binds hooks to use cases and `data/adapter.ts`, exports what `payload.config.ts` registers.          |
| Screens                          | `ui/`          | Driving adapter: renders our types.                                                                          |
| Entry: server actions            | `actions.ts`   | Driving adapter (Next.js server actions): validates input and calls a use case.                              |
| Entry: composition               | `server.ts`    | Wiring: exports use cases and screens to the app shell (target: binds ports to adapters).                    |

The core is `domain/`, `application/` and the shared kernel. Driving adapters call the core, driven
adapters are called by it through a port. The labels to use in prose are in the record's section 4.

**Today** there are two ports: `HumanVerifier` (an outside service, the robot check; in the shared
kernel, `src/platform/lib/humanCheck.ts`) and `ChartAdapter` (swappable chart libraries; in the
design system, `src/platform/ui/chart/chartAdapter.ts`). Ports in `domain/` are the target: no
`domain/` declares one, and storage has none: use cases call `data/` functions directly, because Payload's Local API was taken as the abstraction
([0002](decisions/0002-no-repository-layer.md)). Replacing Payload therefore means rewriting `data/`
and `cms/`. The **target** is a port in `domain/` for every area, bound in `server.ts`, so the core
does not know Payload exists; the record ([0026](decisions/0026-architecture-model.md)) supersedes
that cost of 0002 and lists the work.

**Content in the core is ours, not the CMS's** (#1697). A DTO field that holds an image uses
`ImageRef` from `platform/lib/`: our own interface with only what the site reads (address, alt text,
size, focal point, the smaller copies, credit and license), which `Media` takes. A field that holds
rich text uses `RichTextValue`, an opaque type: the core carries it and never looks inside, and
only the rich-text renderer (`platform/richtext/`, which `RichText` reads through `toEditorState`)
and the Payload adapter kit know it is a Lexical document. Rich text is the one declared exception
to translating Payload's shapes ([0026](decisions/0026-architecture-model.md) §1.5). Each `data/`
mapper builds them with the adapter kit's `toImageRef` and `toRichTextValue`, the one place a
Payload media record or editor document becomes the core's type. The kernel imports no Payload
package, editor type or generated type, and lint fails it (G6).

**A link to another area's content is declared by the area that owns it** (rule D2, #1879). A
relation field may point at another area's content type only when that owner lists it: an area
keeps a `DATA_LINKS` list in its own `cms/dataLinks.ts`, one row per field (the content type that
holds it, the field's path as the data model names it, and the owner's type), and the shared
content base keeps its list in the Payload adapter kit (`categoryLinks.ts`). A row counts only for
a type its owner owns, and the scan fails on one that names another's. `npm run knowledge:map` reads the lists and counts every undeclared link as
a D2 finding ([0026](decisions/0026-architecture-model.md) §3.2).

What this buys:

- **Another presentation can reuse the core.** Use cases return plain objects, so an iCal feed, a
  JSON route for a future app, or a redesigned UI calls the same use cases. Behaviour
  a component needs (filters, paging, open and closed state) lives in a headless hook that renders
  nothing, so it survives a redesign.
- **The look is one file.** Components use semantic token classes (`bg-primary`,
  `text-muted-foreground`). `platform/theme/tokens.ts` lists every token, a test checks the
  theme defines each one in light and dark mode, and a new look means new token values, not
  component edits ([0006](decisions/0006-clean-layers-and-pluggable-themes.md), #146).

## Dependency rules

> **Status (2026-12-09):** every business area has moved to the layers above (#127), and lint fails
> on an import that breaks the rules below in every area (#137, #1820). Breaks that existed when a
> rule was switched on wait in the [baseline](#the-baseline), which only shrinks. What is still
> outside the rules is listed in [Exceptions](#exceptions).

1. **Inward only.** The driving adapters (Screens `ui/`, `actions.ts`, and the app shell) call the
   core (Use cases, Domain rules); the other adapters (Data access `data/`, CMS schema `cms/`)
   depend on Domain rules. `domain/` imports no framework and nothing from `data/`, `cms/` or
   `ui/`; it may use `platform/lib/`. This is the target for the whole core: today server `ui/`,
   `actions.ts` and use cases still call `data/` (see **Today** under [Layers](#layers-the-core-stays-still-the-edges-can-change)).
2. **Entry files only.** Outside a business area, import it only through its entry files: `index.ts`
   (types and pure rules) from anywhere, including `src/proxy.ts` and client components;
   `actions.ts` from `app/`; `server.ts` from server code in `app/`; and `cms.ts` from
   `payload.config.ts`. `app/` may also import `platform/` directly.
3. **No business area imports another.** Business areas meet only in the composition roots: pages, layouts
   and the block registry in `app/`, and `payload.config.ts`
   ([0008](decisions/0008-compose-modules-at-the-app-level.md)). For example, the post page calls
   `news` and `events` and passes both results to its components, and `payload.config.ts` hands
   the form block from `contact` to `site`'s Pages collection factory. `platform/` imports no
   business area.
4. **Server-only code stays out of the CMS config.** `data/` and `server.ts` start with
   `import 'server-only'`. In `application/` that guard is an L3 violation tagged as a quick fix (the
   owner's decision of 2026-12-06, #1766): lint keeps client code from importing a use case (rule
   5), so the guard is not what protects them. `scripts/architecture/server-guard.test.mjs` fails if
   `server.ts` or a `data/` file that imports anything loses the guard. The exception is what an
   area's `cms.ts` loads: it binds the hooks to use cases and `data/adapter.ts` (the owner's
   decision of 2026-12-12, #1809), so `data/adapter.ts` and the `data/` files it imports carry no
   guard, and the same test fails if one of them gains it. An entry file (`server.ts`, `actions.ts`,
   `cms.ts`) may import one `data/` file, `data/adapter.ts`, to bind it. Any other `data/` import,
   from an entry file, `application/` or a server component in `ui/`, is a violation (L12, L4 or
   L10) that lint holds in its [baseline](#the-baseline) and the scan counts.
   `cms/` and `cms.ts` never reach anything server-only: the Payload CLI loads every hook outside
   Next.js, where `server-only` throws. A hook reaches the core only through the small port that
   `cms.ts` binds for it, with the `req` it is given.
5. **Client code in `ui/`** (`*.client.*`, `use*.ts` hooks, `ui/api.ts`) gets DTOs as props and
   never imports `data/`, `application/` or `server.ts`. To change something it calls a server
   action (`accounts`: sign-up, sign-in, passwords) or a Payload REST endpoint through the
   business area's browser client (`contact`'s form, with the robot check).
6. **Payload at the edges.** Runtime imports of `payload`, `@payloadcms/*` or `@payload-config`
   are allowed only in `data/`, `cms/`, `platform/` and `payload.config.ts`. `import type` is
   allowed anywhere. The generated `app/(payload)/` (including the admin import map, which loads
   admin components by path) and `migrations/` are exempt from this rule and rule 2.
7. **Access is explicit.** Every Local API call passes `overrideAccess`: the Local API skips
   access control by default ([Payload access control](https://payloadcms.com/docs/access-control/overview)).
8. **DTOs out.** Use cases return the business area's own types (`EventSummary`, `EventDetail`), never
   raw Payload documents. A read-only list that needs no reshaping (FAQ, resources) may skip the
   mapper: its query loads the fields with `select` and returns the result as it is. Its type is
   either a named `Pick<>` of the generated type or a hand-written type in `domain/` that mirrors
   those fields; prefer the hand-written one. It keeps `@/payload-types` out of the domain and is
   still checked, because the `select`-narrowed result must be assignable to it, so a field that
   drifts fails `tsc`. Blocks and heroes take plain props too: a `to…Props` mapper in `data/` builds
   them, and `RichText` and `Media` take `RichTextValue` and `ImageRef` ([0013](decisions/0013-cms-content-through-mappers.md)).
9. **No colors in components.** Semantic token classes only: `text-primary-foreground` on
   `bg-primary`, never `text-white`; no palette classes, hex values or inline styles. Text and
   overlays on photos will use `on-image` and `scrim` tokens (#146); until then `white` and `black`
   are allowed there only. #146 also replaces the existing raw colors. Where
   [`ui-ux-design.md`](../guidelines/ui-ux-design.md) or the
   [frontend patterns](../guidelines/frontend-patterns/README.md) use raw `white` or `black`
   anywhere but text and overlays on photos, this rule wins until #146 updates them.

**Rule ids.** The model numbers its rules G (between groups), L (between layers) and D (data), each
marked **E** (lint enforces it today), **B** (lint enforces it everywhere, with today's breaks in
the [baseline](#the-baseline)), **P** (partly) or **N** (new). The statements, status and
what breaks today are in [0026 section 2](decisions/0026-architecture-model.md#2-dependency-rules);
the rules above map to them as follows.

| Rule above                         | Ids and status                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------- |
| 1 Inward only                      | L1 (B), L3 (B), L4 (B), L5 (E), L6 (B), L7 (P), L9 (E), L10 (B), L11 (E), L13 (E)      |
| 2 Entry files only                 | G2 (E), G4 (E), L12 (B)                                                                |
| 3 No business area imports another | G1 (E), G3 (E), D3 (N)                                                                 |
| 4 Server-only stays out            | L7 (P), L8 (N)                                                                         |
| 5 Client code in `ui/`             | L10 (B: no `ui/` file imports `data/`; client files also not `application/`)           |
| 6 Payload at the edges             | G5 (E, with 1 allowed route: seed), G6 (B), G7 (B), G8 (E), G9 (B), G10 (B), L2 (N)    |
| 8 DTOs out                         | L2 (N), D1 (E in effect: the scanner knows each owner, lint does not check it), D2 (N) |

Rules 7 and 9 have no id yet. How the B rules became lint errors with a baseline, and what comes
after it, is in [0026 section 2.4](decisions/0026-architecture-model.md#24-how-they-are-enforced);
what breaks them today is section 3.

How they are checked: [`eslint.boundaries.config.mjs`](../../eslint.boundaries.config.mjs)
checks the imports in rules 1–3 and 6, the `cms/` part of rule 4 and the `data/`, `application/` and
`server.ts` parts of rule 5, as errors in every area (#137, #1766, #1820;
`scripts/architecture/lint-client.test.mjs` also fails a module file marked `'use client'` that is
not named as client code, so the limit sees it). It also fails on a file under `src/` that belongs
to no known part (`app/`, a business area, `platform/`, the seed or a root file), so a new top-level
folder can't appear unnoticed. Tests, stories and test helpers (`testing/`) are outside the B rules:
they may import what they check. "Payload" is one list in the model (`PAYLOAD_SOURCES`), and the lint
reads it. `scripts/architecture/lint-every-area.test.mjs` fails if a B rule stops firing in an area
other than Events, and `scripts/architecture/lint-scan-agree.test.mjs` fails if lint and the map
scanner disagree on any import break, file by file and rule by rule, so the two can't drift. For the
rest of rule 4, `server-only` fails the build when browser code imports server code, and CI's
`payload migrate` fails when the CMS config reaches it. Review covers rules 7 and 8; rule 9 comes
with lint and the theme test (#146). Vitest aliases `server-only` to an empty module so `data/`
mappers can be unit-tested.

### The baseline

The breaks the B rules found when they were switched on (#1820) are listed in
[`eslint-suppressions.json`](../../eslint-suppressions.json), ESLint's own bulk suppressions file:
how many boundary breaks each file may still have, all rules together. Lint stays green on them and
fails any new one. The list may only shrink:

- **A new break fails lint**, also one more break in a file already listed.
- **A fixed break fails lint too,** until you remove it from the list: run
  `npx eslint . --prune-suppressions` and commit the smaller file.
- **The list never grows.** A CI step (`node scripts/architecture/lint-baseline.mjs --against origin/main`)
  fails a pull request whose list holds a file that `main` doesn't, or more breaks in a file, or any
  entry for a ported area (all nine, since #1939). Moving a listed file is a new entry, so fix its breaks
  as you move it. Never add an entry by hand or with `--suppress-all`: fix the import instead, or
  raise an exception with the owner ([Exceptions](#exceptions)).

The list counts breaks per file, not per import or rule id, so swapping one forbidden import for
another in the same file still passes; `lint-scan-agree.test.mjs` and the map still show which rule
each break is. The exact ratchet, a scanner baseline of each connection,
comes later ([0026 section 2.4](decisions/0026-architecture-model.md#24-how-they-are-enforced)).

## Today vs target

This page describes what lint enforces today. The model asks for more (a core with no Payload,
Next.js or React; ports; one owner per content type), and the gap is listed connection by
connection in [0026 section 3](decisions/0026-architecture-model.md#3-today-vs-target). The system
map (`developer/app/map/`, built by `npm run developer:build`, see [tooling](../project/tooling.md))
draws today's imports as plain lines. The record's [section 3.3](decisions/0026-architecture-model.md#33-how-the-scanner-derives-the-two-layers)
plans two layers on it: the **to remove** status on today's lines and the **to build** target lines.
The scan already gives every line its status and lists each connection to remove, with its rule
(`npm run knowledge:map` prints the count per rule and per area, #1696), and adds the target ports
with their to-build lines and the findings each replaces (#1707). The model file keeps a copy of
every row of the record's 3.2 table, not only the few ports 3.3 names, and a test holds the copy to
the record; where each port lives and which findings it takes are engineering choices marked as
such there. The map draws today's lines without their status, and leaves the target ports and the
to-build lines out until it draws that layer in its own style (#1709). Phase one changes no code
under `src/`.

## Where does it go?

| You are adding…                                                       | Put it in                                                                                                                                                                   |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A business rule (the event categories, `isEventScope`)                | the business area's `domain/`, with a unit test                                                                                                                             |
| A use case other code calls (list, submit, publish)                   | the business area's `application/`, exported from `server.ts`; a server action calls it. A plain read has none                                                              |
| A database read or write                                              | the business area's `data/`, called from `application/`, `actions.ts`, `server.ts`, server `ui/`; hook: `req.payload`                                                       |
| A color, font, corner radius or shadow                                | a token in `platform/theme/tokens.ts`, with its value in `src/themes/default/`                                                                                              |
| A seasonal ornament or other per-theme behaviour tokens can't express | an option in `platform/theme/options.ts` (with a default), set per theme in `platform/theme/registry.ts`                                                                    |
| A button size, card style or other UI variant                         | the primitive in `platform/ui/` (its `cva` variants), not in the feature component                                                                                          |
| A collection, field, Payload hook or plugin option                    | the business area's `cms/`, exported from `cms.ts` and registered in `payload.config.ts`                                                                                    |
| A component used by one business area                                 | the business area's `ui/`                                                                                                                                                   |
| A component or helper used by two or more business areas              | `src/platform/` (move it there on the second use)                                                                                                                           |
| A page or URL                                                         | `src/app/`, as a thin file that calls a business area                                                                                                                       |
| Code where two business areas meet                                    | `src/app/` (a page, layout or the block registry) or `payload.config.ts`, never inside a business area                                                                      |
| An outside service (Cloudflare, Mailgun, a city calendar feed)        | a port in the area's `domain/`, its adapter in `data/` (or `cms/` for a hook), or in a platform service once shared ([conventions](conventions.md#interfaces-and-adapters)) |

A rule the site only ever applies as a query filter, like the events upcoming rule (`inScope` in
`src/modules/events/data/scope.ts`), may live only in `data/`, as the function that builds the
`Where`, with its own unit test. Don't also write it as a pure function in `domain/`: two copies
drift, and the tested one may not be the one that runs.

## Exceptions

The Payload website template's folders are gone (#137). These stay outside the structure above,
on purpose:

| Path                    | Why                                                                    |
| ----------------------- | ---------------------------------------------------------------------- |
| `src/endpoints/seed/`   | Demo data and the seed script; only `app/` may import it (lint)        |
| `src/migrations/`       | Generated by `payload migrate:create`                                  |
| `src/app/(payload)/`    | Payload's generated admin and API routes, with the admin import map    |
| `src/payload-types.ts`  | Generated by `npm run generate:types`                                  |
| `src/*.ts` (root files) | `payload.config.ts` (CMS composition, plugins included) and `proxy.ts` |

ESLint skips the seed and the generated files, so they are also exempt from the 250-line limit.
The seed script (`src/endpoints/seed/index.ts`) is the one hand-written file above it.

## More

- [Conventions](conventions.md): naming, entry files, interfaces, file size, tests.
- [Glossary](glossary.md): business terms, defined once.
- [Data model](data-model.md): every collection and global, its fields and its access rules.
- [Review queue](review-queue.md): how suggested events and posts wait for staff.
- [Account ports](account-ports.md): the port, binding, fake and contract cases of each sign-in and
  account flow.
- [Agent access](agent-access.md): how agents read content and suggest it over MCP.
- [Decision records](decisions/README.md): why things are the way they are.
