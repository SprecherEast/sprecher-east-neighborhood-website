# 0026: The architecture model: groups, layers, rules, and a core independent of Payload

- **Date:** 2026-12-04
- **Status:** Accepted. Supersedes decision 0002 in part (the accepted cost of no repository layer); 0016 stands.
- **Amended:** 2026-12-06, the owner's decisions recorded on #1709 and #1753 (#1766): the scan counts no generated or git-ignored file, so the showcase registry (item 25) is generated beside the showcase instead; `server-only` in use cases is an L3 violation tagged as a quick fix, and lint keeps client and browser code from importing a module's `application/` or `data/`, while `domain/` stays open to client code, because it is plain TypeScript with no framework and no guard to replace, and client forms validate with its schemas (this reading was confirmed by the owner on 2026-12-06, #1766); L12 covers `actions.ts`; counts are given as violations at locations.
- **Amended:** 2026-12-07, the owner's decision of 2026-12-06 recorded on #1780: the layer called "use cases" is the **application layer** (its industry-standard name), the folder `application/` in each area; each file in it is still a use case named for what it does. A rename only: rule IDs keep their numbers and the core is still domain, application and the shared kernel.
- **Amended:** 2026-12-07, the Events pilot (#1776, #1777), on the owner's decisions of 2026-12-06 recorded on the epic (a small port in the use cases' terms, a thin translator, "events a visitor may see", editor preview and caching at the edge, lint on for Events with no exceptions, the pattern written here): §3.2 says how an area moves onto its storage port; L4 and L12 become partly enforced (Events); L12 lets the entry files import the area's one adapter file, which exports only the adapter typed by its ports, and lint and the scan check it.
- **Amended:** 2026-12-07, step 3 of the Events pilot (#1776, #1778), within the same decisions: the categorized trait's read port is a kernel file (`src/platform/lib/categorized.ts`) the Payload adapter kit implements; D2's "the owner lists it in its contract" is read from the `DATA_LINKS` list the adapter kit keeps beside that store (`src/platform/payload/categoryLinks.ts`), not from the kernel, because the rows name collection slugs and stored field paths (item 3); §3.2 says how an area moves onto the trait.
- **Amended:** 2026-12-07, step 4 of the Events pilot (#1776, #1765), on the owner's decision of 2026-12-06 recorded on #1765: `next/cache` in a `cms/` hook breaks L7 as written, so the scan counts Next.js and React in `cms/` under L7 (item 20), not L8, and L7 becomes partly enforced; the coupling includes the route patterns the hooks knew, so the hooks only announce through the Content changed port and the route knowledge moves to its Next.js adapter at the app edge; §3.2 says how.
- **Amended:** 2026-12-09, the owner's decision of 2026-12-08 to switch the boundary lint on across the whole site before more refactoring (#1820): the import rules G6, G7, G9, G10, L1, L3, L4, L6, L10 and L12 become **B**, enforced in every area with a tracked baseline of today's breaks that may only shrink (2.4, lint side); L10 now covers server components reading `data/`, as written; L1 refuses Node built-ins. The exact ratchet of 2.4 stays a later step.
- **Amended:** 2026-12-10, from the Events and categories review (#1818, #1828), within the same decisions: a data link to the content base is declared by the base, from the content type that stores the field, whichever area's code made it, so the "this week" block's row category (Events' block, stored in Site pages' layout) is a row of `DATA_LINKS`; §3.2 says so.
- **Amended:** 2026-12-10, from the Events and categories review (#1818, #1826), within the same decisions: a port carries no Payload result shape or storage-generated id either, so the kernel's paging results (`FeedPage`, `FeedMore`) use the site's own names and ids cross ports as the kernel's opaque `ItemId`; §3.2 says so.
- **Amended:** 2026-12-10, from the Events and categories review (#1818, #1827), within the same decisions: the core holds no page address, screen prop, visible wording or clock read either, so a use case takes `today` as an argument from the composition root and answers in the area's own types, and `ui/` makes the links, labels and props; §3.2 says so.
- **Amended:** 2026-12-10, step 1 of the Accounts epic (#1834, #1835), within the same decisions: the Background tasks port is built, a kernel type (`src/platform/lib/backgroundTasks.ts`) that a use case takes as an argument, with its Next.js adapter in Platform services (`src/platform/service/nextBackgroundTasks.ts`), bound by Accounts' `server.ts` and `actions.ts`, and a queued double for tests; the six Accounts use cases that sent mail with Next's `after()` no longer import `next/server`, so L3 counts 6 fewer; §3.2 says how.
- **Amended:** 2026-12-10, step 2 of the Accounts epic (#1834, #1838), within the same decisions: Accounts' storage port is built for its four password flows (forgot password, reset from a link, password sign-in, changing your own password), in `domain/ports.ts`; a port answers with outcomes in the core's words and the adapter translates the store's errors into them, so a store throws only when it fails on its side; the account a change acts on is the session's own, read by the store. The four use cases take the port first and import no `data/` or `server-only`, so L4 counts 7 fewer and L3 4 fewer; §3.2 says how.
- **Amended:** 2026-12-12, step 2 of the Port epic (#1856, #1858), within the same decisions: the Per-request memo adapter is built in Platform services (`src/platform/service/requestMemo.ts`) and Events' `server.ts` uses it in place of React's `cache`; News, Site pages and Roadmap move their `cache` calls to their own `server.ts` with it; §3.2 says how.
- **Amended:** 2026-12-10, from the Events and News epic for AI agent access (#1869, #1870), within the same decisions: the Suggestion intake port is declared once in the shared kernel (`src/platform/lib/suggestions.ts`), not in each area, because Events and News each bind the same contract; it has no caller yet, so no count changes; §3.2 says how.
- **Amended:** 2026-12-12, step 1 of the Email verification epic (#1885, #1887), within the same decisions: its storage port is built (`ConfirmationStore`, one read for now) with a Payload store and a fake held to one contract suite, bound in `server.ts`; the confirm page's use case no longer imports `server-only` or `data/`, so L3 and L4 count 1 fewer each, and lint holds the area with no baseline entry.
- **Amended:** 2026-12-12 (#1955), no rule or decision changed: the live violation counts leave the record for the generated catalog, so section 2's last column says what the scan counts and section 3.1 says what and where, with progress as a status, and refactoring pull requests stop editing the same lines.
- **Amended:** 2026-12-12, the permission rules and the viewer are built in the kernel (#1857, within the decisions of 1.8): `permissions.ts` and `viewer.ts` hold what each role may do, the adapter kit's role checks answer through them, and the design system and Accounts no longer import the adapter kit for a role check; §3.2 says so.
- **Amended:** 2026-12-12, Roadmap's plan source port (#1910, step 2 of #1905), within the same decisions: Roadmap's use cases read the plan through `PlanSource`, bound in `server.ts` with the per-request memo, the clock and the build-phase choice; the area joins `PORTED_AREAS`; items 8 and 11 follow, and two wording slips left by #1907 are fixed.
- **Issues and PRs:** [the decision-record issue](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/1693) (the draft, the review it rests on and the owner's answers are on it).

## Context

The owner's goal (2026-12-04, voice call, summarized on the issue): the business core does not depend
on Payload. The core sends and saves data through storage interfaces of our own; Payload, a plain
database, another headless CMS or a remote service are adapters behind them. This replaces the
cost decision 0002 accepted (no repository layer, so swapping Payload means rewriting `data/`). The
reason is practice and showcase: clean architecture and domain-driven design at an enterprise
standard, where each deliberate over-engineering choice records its reason. Microservices are not a
goal.

This record is phase one of that work: the model, the labels and the rules. Docs, the knowledge
layer and its sync, and the map are relabelled to match. No code under `src/` moves or
changes behavior in phase one.

Every count below comes from a scan of the code on 2026-12-04: 869 source files under `src/` (tests,
stories and generated files left out), read with the TypeScript compiler so relative imports and
type-only imports are both seen. The map scanner rechecked the counts of sections 2 and 3.1 on
2026-12-05 (#1696, 3.3); where they differed, its figures replaced the draft's. Section 3 says
what and where, with progress as a status; the sizes in its last column are that day's estimates.
How many violations each rule and area has today is generated (section 2).

- **The core** is each business area's `domain/` and `application/`, plus the shared kernel
  (`src/platform/lib`). It should compile and pass its tests with no Payload, Next.js or React installed.
- **Payload is an adapter.** It sits in each area's `data/` and `cms/`, in `src/platform/payload`,
  and in `payload.config.ts`. Nothing else should know it exists.
- **Today the lint rules all pass**, but they allow five things the goal forbids: type-only imports
  of Payload, Next.js in the application layer, use cases calling `data/` directly, business logic inside CMS
  hooks, and one area reading another area's tables.
- **The biggest hidden coupling is not an import.** 32 files in `cms/` folders run the
  application's logic against Payload's request object. Email verification and Contact forms have
  almost no use cases: their flows live in hooks.
- **The UI kit and rich text do not depend on each other both ways.** The only edge from the UI kit
  to rich text is one generated file; the real direction is that rich text builds on the UI kit.

## Decision

Sections 1 to 4 are the model. Section 3 is the inventory of what to remove and what to build.
Section 5 outlines the later phases and states what the model does not promise. Section 6 records
the owner's answers to the questions the draft left open. The section and item numbers are stable:
other issues refer to them.

### 1. The model

#### 1.1 Zoom levels (C4)

C4 names four zoom levels. We keep the levels and say plainly what each one is here. C4 defines a
component as related functionality behind a well-defined interface, and says components are not
separately deployable. Our areas fit that because every area is reached only through its entry files.

| Level | C4 name        | Here                                                                                  |
| ----- | -------------- | ------------------------------------------------------------------------------------- |
| 1     | System context | The Sprecher East website, the people who use it, and the outside systems it talks to |
| 2     | Containers     | The things that run: listed below                                                     |
| 3     | Components     | The eight groups, and inside "Business areas" the nine bounded contexts               |
| 4     | Code           | The five layers inside an area, plus its entry files                                  |

**Level 1: who and what is outside.** Neighbors (readers), residents with an account, editors and
admins, AI agents (over MCP), and the developers. Outside systems: GitHub (the Roadmap reads it),
Cloudflare Turnstile (robot check), the SMTP mail provider, Google sign-in, and the neighborhood
forum (linked only).

**Level 2: what runs.**

| Container             | What it is                                                                                                       | Where in the repo                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Web application       | One Next.js process with Payload inside: public site, admin, REST and GraphQL, the MCP endpoint, the job runners | `src/`                                 |
| Database and uploads  | The SQLite file and the uploaded media on disk                                                                   | runtime only (`public/media`, `data/`) |
| Reverse proxy         | Caddy: HTTPS, limits, previews                                                                                   | `ops/caddy*`                           |
| Analytics             | Umami, self-hosted                                                                                               | `ops/install-umami*`                   |
| Developer site        | Static pages: the system map and the showcase                                                                    | `developer/`                           |
| Intelligence pipeline | Scheduled AI agent runs that suggest drafts through MCP                                                          | `intelligence/`                        |
| CI and deploy         | GitHub Actions and the server scripts                                                                            | `.github/`, `ops/`                     |

The web application stays one deployable unit (a modular monolith).

#### 1.2 The eight groups (level 3)

| Key          | Group                          | One-line purpose                                                                                                           | May know Payload?                |
| ------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `business`   | Business areas                 | What the site does for neighbors: nine bounded contexts                                                                    | Only in `data/` and `cms/`       |
| `shell`      | App shell                      | Routes and the two composition roots, where areas are joined                                                               | Only `payload.config.ts`         |
| `kernel`     | Shared kernel                  | Small pure types and helpers every area shares, including the shared content base (1.7)                                    | Never                            |
| `design`     | Design system                  | The UI kit and the theme                                                                                                   | Never                            |
| `services`   | Platform services              | Our adapters to the CMS and to outside services                                                                            | Yes: this is where Payload lives |
| `external`   | External systems and libraries | What we do not own: Payload, Next.js, React, SQLite, npm packages, outside services                                        | n/a                              |
| `governance` | Governance                     | What we have agreed: decision records, guidelines, agent rules                                                             | n/a                              |
| `delivery`   | Delivery                       | Who does the work and how it ships: agent skills, AI agents, role guides, process documents, CI workflows, scheduled tasks | n/a                              |

Governance and Delivery replace the single "How we work" group of the draft. The split follows one
question: is it an agreement (Governance) or the machinery that does and ships the work (Delivery)?

Inside Governance and Delivery, each document folder is its own area, and its subfolders nest under
it. A test caps how many parts any node holds, so no node becomes a dumping ground (the cap is
fixed when the test is written).

#### 1.3 The nine business areas (bounded contexts)

"Subdomain" is the DDD word for how much an area is our own invention: **core** (the reason the site
exists), **supporting** (needed, ours, not special), **generic** (every site has it).

| Folder         | Area name          | Purpose                                                                     | Subdomain  | Owns (Payload names kept)                                                     |
| -------------- | ------------------ | --------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------- |
| `events`       | Events             | Listings, the upcoming rule, this week, official meetings                   | Core       | `events`                                                                      |
| `news`         | News               | Posts, authors, search, top issues                                          | Core       | `posts`, `search`                                                             |
| `agents`       | AI agent access    | MCP access, keys, OAuth sign-in, suggestions, the publish rule, run history | Core       | `agent-runs`, `agent-review-items`, `oauth-clients`, `oauth-tokens`, API keys |
| `site`         | Site pages         | CMS pages, page blocks, heroes, header, footer, redirects                   | Supporting | `pages`, `redirects`, `header`, `footer`                                      |
| `directory`    | Directory          | FAQ, local resources, team members                                          | Supporting | `faq`, `resources`, `team-members`                                            |
| `contact`      | Contact forms      | Form safeguards, robot check, held emails, retention                        | Supporting | `forms`, `form-submissions`                                                   |
| `roadmap`      | Roadmap            | The public plan, read from GitHub                                           | Supporting | none (reads GitHub)                                                           |
| `accounts`     | Accounts           | Sign-up, sign-in (password, Google, passkeys), resets, roles                | Generic    | `users`, passkeys, social link requests                                       |
| `verification` | Email verification | Confirming an address by link: token, expiry, limits                        | Generic    | `email-confirmations`                                                         |

Categories and tags are owned by no area: they belong to the shared content base (1.7).
Accounts and Email verification stay two areas, as the folders are. The intelligence pipeline is not
a tenth area: it is its own container and a customer of AI agent access, and it sits under Delivery.

#### 1.4 The five layers (level 4), with their ports-and-adapters role

Ports and adapters (hexagonal architecture) splits the outside into two sides: **driving** adapters
call the core (a page, a hook, a test), **driven** adapters are called by the core through a
**port** (a database, an email sender).

| Folder         | Layer name              | Role                                                                                                                         | Core?   |
| -------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------- |
| `domain/`      | Domain rules            | Types, rules, and the ports (interfaces the core needs)                                                                      | Core    |
| `application/` | Application layer       | Holds the use cases, one file for each user goal: who asks, load through a port, apply rules, return our own types           | Core    |
| `data/`        | Data access             | Driven adapter: implements the storage ports with Payload. The anticorruption layer: Payload documents become our types here | Adapter |
| `cms/`         | CMS schema              | Payload's side: collection config (part of the storage adapter) and hooks, endpoints and MCP tools (driving adapters)        | Adapter |
| `ui/`          | Screens                 | Driving adapter: React components that render our types                                                                      | Adapter |
| `index.ts`     | Entry: contract         | The area's published language: types and pure rules, safe anywhere                                                           | Core    |
| `server.ts`    | Entry: composition      | Binds use cases to adapters and exports them to the app shell                                                                | Wiring  |
| `actions.ts`   | Entry: server actions   | Driving adapter (Next.js server actions)                                                                                     | Adapter |
| `cms.ts`       | Entry: CMS registration | What `payload.config.ts` registers                                                                                           | Adapter |

Two changes from the earlier docs: `actions.ts` is an adapter, not "application" (it is a Next.js
file by nature), and ports live in `domain/` (the repo's existing convention, and `cms/` may already
import `domain/`, so hooks can use them). Every area gets ports, including the small ones: the aim
is a uniform model and one lint rule.

#### 1.5 Context map

Relationship types are the standard DDD ones.

| Between                                                         | Relationship                                                  | Today                                                                                                                                              | Target                                                                                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Every area ↔ Shared kernel                                      | Shared kernel                                                 | Holds, but the kernel leaks Payload types                                                                                                          | A kernel with no framework in it                                                                                              |
| Every area ↔ Payload                                            | Anticorruption layer in `data/`                               | Partial. Conformist in places: Directory mirrors stored fields, Site pages returns the stored page shape, the kernel's image type is Payload's     | Anticorruption layer everywhere. Rich text is the one declared exception: carried as an opaque value                          |
| Sign-in and editing screens ↔ Payload                           | Conformist, on purpose                                        | Payload's                                                                                                                                          | Stay Payload's, used through our own interfaces. Roles and what each role may do are our domain, the same under any CMS (1.8) |
| Roadmap ↔ GitHub                                                | Anticorruption layer                                          | Holds (`data/github.ts` plus `domain/plan.ts`). The best existing example                                                                          | Same, behind a named port                                                                                                     |
| Contact forms ↔ form-builder plugin                             | Conformist                                                    | Screens are typed by the plugin                                                                                                                    | Anticorruption layer: our own form types                                                                                      |
| Events, News, Site pages, AI agent access ↔ shared content base | Shared kernel                                                 | Categories are News's; the others reach them through the database: relation fields and direct queries. Events reads them through the trait (#1778) | One shared "categorized" trait and shared tags, in the content base (1.7); no area owns them                                  |
| Accounts → News, AI agent access                                | Customer/supplier. Accounts supplies who a person is          | Relation fields to `users`; News reads `users` in a hook                                                                                           | Published language: an account reference in Accounts's contract                                                               |
| Accounts → every area                                           | Open host service                                             | Holds: `getCurrentUser`, `requireRole`, roles in the kernel                                                                                        | Same                                                                                                                          |
| Email verification → Accounts, Contact forms                    | Publisher and listeners ("email confirmed")                   | Holds, wired in `payload.config.ts`, typed by Payload's request                                                                                    | Same event, typed by our own port                                                                                             |
| Events, News → AI agent access                                  | Customer/supplier. Agents write suggestions into their tables | Conformist: Agents hard-codes `events`, `posts`, `categories` and writes them directly                                                             | Events and News each expose a "take a suggestion" contract; Agents calls it                                                   |
| AI agent access → outside AI agents, Intelligence pipeline      | Open host service with a published language (the MCP tools)   | Holds                                                                                                                                              | Same                                                                                                                          |
| Site pages → News, Events, Contact forms                        | Customer/supplier. Site pages hosts their blocks              | Composed in the app shell (good); the archive block hard-codes `posts`                                                                             | Blocks carried as opaque, mapped by the owner                                                                                 |
| Directory                                                       | Separate ways                                                 | Holds (uses media only)                                                                                                                            | Same                                                                                                                          |
| App shell → every area                                          | Composition root                                              | Holds                                                                                                                                              | Same, and also where ports are bound                                                                                          |
| Design system → every screen                                    | Supplier (generic)                                            | Holds, with three Payload leaks                                                                                                                    | No Payload                                                                                                                    |

#### 1.6 Complete classification

**Under `src/`**

| Path                                                                                     | Group             | Note                                                                                                                    |
| ---------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/modules/{events,news,agents,site,directory,contact,roadmap,accounts,verification}`  | Business areas    | One bounded context each                                                                                                |
| `src/app/(frontend)/**`, files directly in `src/app` (`*.ts(x)`, icons, favicon, README) | App shell         | Routes, layouts, sitemap, robots, static assets of the routes; the block registry is `(frontend)/[slug]/pageBlocks.tsx` |
| `src/payload.config.ts`                                                                  | App shell         | The CMS composition root                                                                                                |
| `src/proxy.ts`, `src/environment.d.ts`                                                   | App shell         | Request proxy; env typing                                                                                               |
| `src/endpoints/seed/`                                                                    | App shell         | Demo data. A permanent, listed exception: it talks to Payload directly                                                  |
| `src/platform/lib/`                                                                      | Shared kernel     |                                                                                                                         |
| `src/platform/ui/`                                                                       | Design system     | The UI kit                                                                                                              |
| `src/platform/theme/`, `src/themes/`                                                     | Design system     | Token contract, theme values                                                                                            |
| `src/cssVariables.js`, `src/imageQualities.js`                                           | Design system     | Breakpoints and image quality settings                                                                                  |
| `src/platform/payload/`                                                                  | Platform services | The Payload adapter kit: access, media, link field, jobs, admin parts, preview copy                                     |
| `src/platform/richtext/`                                                                 | Platform services | The rich-text adapter: the renderer and its blocks                                                                      |
| `src/platform/email/`                                                                    | Platform services | SMTP adapter                                                                                                            |
| `src/platform/turnstile/`                                                                | Platform services | Robot-check adapter                                                                                                     |
| `src/platform/seo/`                                                                      | Platform services | Page metadata                                                                                                           |
| `src/platform/analytics/`                                                                | Platform services | Umami adapter                                                                                                           |
| `src/platform/service/`                                                                  | Platform services | `runUseCase`, `runAction`, failure logging                                                                              |
| `src/app/(payload)/`                                                                     | Platform services | Generated by Payload: admin and API routes                                                                              |
| `src/migrations/`, `src/payload-types.ts`                                                | Platform services | Generated by Payload                                                                                                    |

**Repository root**

| Path                                                                                                                                            | Group                          | Note                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------- |
| `next.config.js`, `redirects.js`, `tailwind.config.mjs`, `postcss.config.*`, `public/`                                                          | App shell                      | Build config and static files (`public/media` is runtime uploads)     |
| `docs/architecture/` (with `decisions/`), `docs/guidelines/`                                                                                    | Governance                     | Decision records and guidelines, each its own area                    |
| `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `CONTRIBUTING.md`, `.claude/rules/`                                                                      | Governance                     | Agent rules and the tool adapters that load them                      |
| Other `docs/` folders and files (knowledge, product, project, UI, reference)                                                                    | Governance                     | What we have agreed and know about the site; each folder its own area |
| `.agents/skills/`, `.claude/skills/`                                                                                                            | Delivery                       | Agent skills                                                          |
| `.claude/agents/`                                                                                                                               | Delivery                       | AI agents                                                             |
| `docs/roles/`                                                                                                                                   | Delivery                       | Role guides                                                           |
| `docs/process/`, `HANDOFF.md`                                                                                                                   | Delivery                       | Process documents                                                     |
| `.github/`, `.husky/`, `.claude/hooks/`                                                                                                         | Delivery                       | CI workflows, checks, hooks, scheduled tasks                          |
| `scripts/`                                                                                                                                      | Delivery                       | Generators, checks, the map scanner                                   |
| `ops/`, `ecosystem.config.cjs`                                                                                                                  | Delivery                       | Deploy, backup, proxy, previews                                       |
| `e2e/`, `playwright.config.ts`, `vitest.*`, `.storybook/`                                                                                       | Delivery                       | Tests and the showcase                                                |
| `developer/`                                                                                                                                    | Delivery                       | The developer site (its own container)                                |
| `intelligence/`                                                                                                                                 | Delivery                       | The intelligence pipeline (its own container)                         |
| `eslint*.mjs`, `eslint-suppressions.json`, `tsconfig.json`, `package.json`, `knip.jsonc`, `lint-staged.config.mjs`, `components.json`, dotfiles | Delivery                       | Tooling config                                                        |
| `.claude/settings.json`, `.claude/launch.json`, `package-lock.json`                                                                             | Delivery                       | Tool settings and the lockfile                                        |
| `data/`                                                                                                                                         | none                           | Empty in git; runtime data only                                       |
| npm packages and outside services                                                                                                               | External systems and libraries | Read from `package.json` and the adapters                             |

The model file settles any tracked path not listed here, with one group each; a test fails on a path
with none.

#### 1.7 The shared content base and its traits

Content types are composed from small traits, not inherited from one base type. A trait is a small
piece of data with its own rules: publishable, scheduled, located, categorized, authored, and so on.
A content type lists the traits it has.

- **Tags belong to the shared content base,** so every content item can be tagged.
- **Categories are the shared "categorized" trait,** not News's. Events, News, Site pages and AI
  agent access use them without any area owning them.
- **A new trait exists only when it brings its own data and rules.** A difference that is only a
  label is a tag or a category value, not a trait.
- The base and its traits are pure types and rules, so they live in the shared kernel. Their storage
  is a port in the kernel, implemented by the Payload adapter kit.

#### 1.8 Sign-in, editing screens and access

- The business core and the public pages are free of Payload.
- Sign-in and the editing screens stay Payload's, used through our own interfaces.
- Roles, and the rules for what each role may do, are our own domain model, the same under any CMS.
  Payload's access checks become a second lock that applies those rules.

---

### 2. Dependency rules

**Status:** **E** = the lint config enforces it today. **B** = lint enforces it in every area, and
the breaks it found when switched on wait in the tracked baseline (2.4) until they are fixed.
**P** = partly enforced. **N** = new. The last column says what the scan counts for the rule. How
many violations each rule has today is generated, never written here: `npm run knowledge:map` prints
them and writes them to the "To remove (decision 0026)" section of `docs/knowledge/catalog.md`,
build output that git does not commit, and the system map on the developer site (`/map/`) draws
them on its To remove layer. A rule the list does not name has none. A pull request that clears
findings leaves this record alone (#1955).

#### 2.1 Between groups

| Id  | Rule                                                                                                                                                                                  | Status                                                                                                                  | What the scan counts                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| G1  | A business area never imports another business area                                                                                                                                   | E                                                                                                                       | Imports                                                                    |
| G2  | Code outside an area imports it only through its entry files                                                                                                                          | E                                                                                                                       | Imports                                                                    |
| G3  | Kernel, design system and platform services import no business area and not the app shell                                                                                             | E                                                                                                                       | Imports                                                                    |
| G4  | Only `payload.config.ts` imports an area's `cms.ts`                                                                                                                                   | E                                                                                                                       | Imports                                                                    |
| G5  | The app shell runs no Payload itself                                                                                                                                                  | E, with 2 allowed routes                                                                                                | preview route, seed route                                                  |
| G6  | The shared kernel imports only itself and listed pure libraries (`zod`). No Payload, Next.js, React, generated types, or other platform folder. Type-only imports count               | B (#1820): lint refuses it in every kernel file (tests may import what they check); today's breaks wait in the baseline | Imports and files (`node:crypto` counts)                                   |
| G7  | The design system imports the kernel and its own UI libraries. No Payload, no generated types, no platform services                                                                   | B (#1820)                                                                                                               | Imports and files                                                          |
| G8  | Among platform services, only the Payload adapter kit, the rich-text adapter and the email adapter import Payload packages                                                            | E                                                                                                                       | Imports                                                                    |
| G9  | Generated Payload types (`@/payload-types`) appear only in `data/`, `cms/`, the Payload adapter kit, the rich-text adapter, `payload.config.ts` and the seed. Type-only imports count | B (#1820)                                                                                                               | Files outside the allowed places (the routes G5 allows are not counted)    |
| G10 | The app shell imports from platform services only through what they export for it, never the Payload adapter kit                                                                      | B (#1820)                                                                                                               | Imports and files (`payload.config.ts`, the composition root, not counted) |

#### 2.2 Between layers inside an area

| Id  | Rule                                                                                                                                                                                                                                                                                                                                                                                                        | Status                                                                                                         | What the scan counts                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | `domain/` imports only its own files, the kernel and listed pure libraries                                                                                                                                                                                                                                                                                                                                  | B (#1820): Node built-ins are refused too                                                                      | Framework imports, and the files that use `node:crypto`                                                                                      |
| L2  | `domain/` holds no Payload vocabulary (query arguments, collection slugs, stored relation shapes)                                                                                                                                                                                                                                                                                                           | N                                                                                                              | The files the scan sees from their text (item 6 lists more by hand)                                                                          |
| L3  | `application/` imports only `domain/`, the kernel and `platform/service`. No Next.js, React, Payload, generated types, or other platform folder                                                                                                                                                                                                                                                             | B (#1820): the whole rule in every area; Events and Email verification have no baseline entry (#1777, #1887)   | Imports and files. The build guard `server-only` is counted as a quick fix (one line each; lint keeps client code from importing a use case) |
| L4  | `application/` reaches storage only through a port declared in `domain/`, never by importing `data/`                                                                                                                                                                                                                                                                                                        | B (#1820): Events and Email verification have no baseline entry (#1777, #1887)                                 | Use-case files and their imports                                                                                                             |
| L5  | `data/` imports only `domain/`, the kernel, the Payload adapter kit and Payload. No `application/`, `cms/`, `ui/`                                                                                                                                                                                                                                                                                           | E                                                                                                              | Imports                                                                                                                                      |
| L6  | `data/` imports no Next.js or React                                                                                                                                                                                                                                                                                                                                                                         | B (#1820)                                                                                                      | Imports and files                                                                                                                            |
| L7  | `cms/` imports only `domain/`, the kernel, platform services and Payload                                                                                                                                                                                                                                                                                                                                    | P: lint refuses our own folders, and Next.js and React (#1765); other packages are not checked                 | Imports and files (the scan counts Next.js and React; other packages are not checked)                                                        |
| L8  | A hook, endpoint or MCP tool in `cms/` holds no flow of its own: it reads its input, calls a use case or a domain rule, and returns                                                                                                                                                                                                                                                                         | N                                                                                                              | `cms/` files that run Payload operations, and their calls                                                                                    |
| L9  | `ui/` imports `domain/`, `application/` (server components only), its own `actions.ts`, the kernel, the design system and the rich-text renderer. Never `cms/`                                                                                                                                                                                                                                              | E                                                                                                              | Imports                                                                                                                                      |
| L10 | `ui/` imports no `data/`, no Payload or plugin types, no Payload adapter kit; client code imports no `application/` either                                                                                                                                                                                                                                                                                  | B (#1820): server components may not import `data/` either; client files keep the `application/` limit (#1766) | Files that read `data/`, use plugin types or use the adapter kit                                                                             |
| L11 | `index.ts` exports from `domain/` only                                                                                                                                                                                                                                                                                                                                                                      | E                                                                                                              | Exports                                                                                                                                      |
| L12 | The entry files reach `data/` only through use cases: `server.ts` binds and exports use cases and screens, `actions.ts` calls a use case; neither imports a raw `data/` function. They may import one `data/` file, `data/adapter.ts`, to bind it: it exports only the area's adapter, a constant typed by the adapter type in `domain/ports.ts` (its stores and translators), never a query or a re-export | B (#1820): Events and Email verification have no baseline entry (#1777, #1887)                                 | Imports and entry files (`server.ts`, `actions.ts`)                                                                                          |
| L13 | `actions.ts` validates input and calls a use case; no `ui/`, no `cms/`                                                                                                                                                                                                                                                                                                                                      | E                                                                                                              | Imports                                                                                                                                      |

#### 2.3 Data rules

| Id  | Rule                                                                                                                                           | Status                                             | What the scan counts                                                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Every content type has exactly one owner: an area, or the shared content base (1.7)                                                            | E in effect (the scanner already knows each owner) | Content types without exactly one owner                                                                                                                                                                                                                                                                                                   |
| D2  | A field that points at another area's content type is a declared data link: the owner lists it in its contract                                 | N                                                  | Undeclared fields and their content types: source files, plus the generated reference pages of plugin-made types (MCP API keys, redirects, search), whose plugin configuration the scan has no file for. Declared fields are not counted (Events' `categories`, #1778; the "this week" block's row category in Site pages' layout, #1828) |
| D3  | An area's `data/` and `cms/` never query or write another area's content type, or the shared content base's tables other than through its port | N                                                  | Calls and files; a call on two content types counts once for each                                                                                                                                                                                                                                                                         |

#### 2.4 How they are enforced

- **Lint (`eslint-plugin-boundaries`, already installed).** Its policies match on element type,
  internal path, package name and import kind (value or type), which covers every G and L rule above
  except L2 and L8.
- **New rules that are already true** (G8, type-only L1) can be switched on as errors at once.
- **New rules with existing breaks** go on as errors with a recorded baseline, in two layers.
  - **Lint side, coarse, in effect since #1820** for every import rule marked **B**: ESLint's
    built-in bulk suppressions keep old breaks quiet and fail a new one. The baseline is
    `eslint-suppressions.json` at the repository root. ESLint fails when a suppressed break is gone
    until `npx eslint . --prune-suppressions` removes it, and a CI step
    (`scripts/architecture/lint-baseline.mjs`) fails a pull request whose baseline holds more breaks
    in a file than `main` does, or any entry for a ported area. A test checks that lint and the
    scanner find the same breaks, file by file and rule by rule. Their limit, stated plainly: they
    count violations per file and ESLint rule, and every G and L rule is one ESLint rule
    (`boundaries/dependencies`), so swapping one forbidden import for another in the same file,
    even under another rule id, passes. They are a first net, not the ratchet.
  - **The ratchet, exact:** a baseline of connection identities (from, to, rule), written by the
    map scanner and committed. A CI check fails a pull request that adds an identity not in the
    baseline, and lets the baseline only shrink: an identity whose violation is gone must be removed
    from it, and none may be added by hand.
- **The map scanner** applies the same rule table to the same imports, and adds what lint cannot see:
  D2 and D3 (from the Payload config and from the content types Payload operations in `data/` and
  `cms/` name), L2 and L8 (from the text of the file).
- **One definition.** The groups, layers, package families and rules are written once in a small
  model file that both the lint config and the scanner import.

We do not need dependency-cruiser. It offers the same things (type-only filters, capture groups, a
known-violations baseline), but lint already gates the build and the TypeScript compiler already
installed reads the imports for the map.

---

### 3. Today vs target

#### 3.1 To remove: connections that exist and should not

Size: **S** up to about 5 files, **M** up to about 20, **L** more.

| #   | From                                                                                                                                                                                    | To                                                                    | Why it's wrong                                                                                                                                                                                                                                                                                                         | Target replacement                                                                                                                                                                                                     | Size                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1   | Shared kernel `lib/content.ts`                                                                                                                                                          | Payload's `Media` type and Lexical's editor type                      | The kernel's image and rich-text types are Payload's, and the domain files and the use case that use them inherit them                                                                                                                                                                                                 | Our own small `ImageRef`; `RichTextValue` as an opaque type. `toImageRef` already exists in the adapter kit (`imageRef.ts`, returning Payload's `Media` today) and will build it                                       | M (41 files name these types)          |
| 2   | Shared kernel `lib/anchorId.ts`                                                                                                                                                         | `payload/shared` (runtime)                                            | The kernel runs Payload code                                                                                                                                                                                                                                                                                           | Our own slug helper                                                                                                                                                                                                    | S                                      |
| 3   | Shared kernel `relationId.ts`, `roles.ts` (`ACCOUNTS_COLLECTION`), `lexicalNodes.ts`                                                                                                    | Payload's stored shapes, by convention not import                     | Payload's relation shape, a collection slug and Lexical JSON builders sit in the kernel                                                                                                                                                                                                                                | Move to the Payload adapter kit and the rich-text adapter                                                                                                                                                              | S                                      |
| 4   | Shared kernel `lib/cn.ts`                                                                                                                                                               | `clsx`, `tailwind-merge`                                              | A styling helper in the kernel                                                                                                                                                                                                                                                                                         | Move to the design system                                                                                                                                                                                              | S (79 importers, one-line change each) |
| 5   | Domain files (Events, News, Site pages, Directory)                                                                                                                                      | Kernel content types                                                  | Follows from item 1                                                                                                                                                                                                                                                                                                    | Fixed by item 1                                                                                                                                                                                                        | with 1                                 |
| 6   | Domain files: AI agent access `oauth/queries.ts`, `oauth/credentialRow.ts`, `scopes.ts`; Directory `types.ts`; Accounts `usersCollection.ts`                                            | Payload vocabulary                                                    | Query arguments, stored relation shapes and mirror types in the domain                                                                                                                                                                                                                                                 | Queries move to `data/` behind a port; mirror types become mapped types                                                                                                                                                | M                                      |
| 7   | Domain files and a kernel file                                                                                                                                                          | `node:crypto`                                                         | Not Payload, but the contract files then need Node                                                                                                                                                                                                                                                                     | Accept and list it, or a small hashing port                                                                                                                                                                            | S                                      |
| 8   | Use-case files                                                                                                                                                                          | Next.js                                                               | Draft mode, run-after-response, redirect, build phase                                                                                                                                                                                                                                                                  | Draft flag passed in by the page; a background-task port (done, #1835); the use case returns a verdict and the screen redirects; metadata moves to `ui/` (done, #1907); the root decides the build phase (done, #1910) | M                                      |
| 9   | Use-case files                                                                                                                                                                          | React `cache`                                                         | A React feature in the core                                                                                                                                                                                                                                                                                            | Per-request memo applied where the use case is bound (`server.ts`)                                                                                                                                                     | S                                      |
| 10  | Site pages `getPageBySlug`                                                                                                                                                              | Generated `Page` type; `data/` block types; adapter kit               | The use case returns the stored page shape                                                                                                                                                                                                                                                                             | A `PageDetail` type in the domain; blocks from other areas carried as opaque                                                                                                                                           | M                                      |
| 11  | Use-case files                                                                                                                                                                          | Payload adapter kit                                                   | Role checks (the kernel now holds the rules, #1857) and link rules imported from the adapter side                                                                                                                                                                                                                      | Pure parts move to the kernel                                                                                                                                                                                          | S                                      |
| 12  | Use-case files                                                                                                                                                                          | Their own `data/`                                                     | The core names its adapter. This is what decision 0002 accepted                                                                                                                                                                                                                                                        | Storage ports in `domain/`, bound in `server.ts`                                                                                                                                                                       | L                                      |
| 13  | AI agent access `application/oauth/oauthServer.ts`                                                                                                                                      | `payload` type, OAuth server library                                  | A library and Payload in the core                                                                                                                                                                                                                                                                                      | An authorization-server port                                                                                                                                                                                           | S                                      |
| 14  | The entry files (L12): `server.ts`, `actions.ts`                                                                                                                                        | Raw `data/` functions                                                 | Plain reads skip the core                                                                                                                                                                                                                                                                                              | The read port, bound in `server.ts`. Still no pass-through use-case file                                                                                                                                               | M, with 12                             |
| 15  | Site pages `SiteHeader`, `SiteFooter`                                                                                                                                                   | `data/`, adapter kit                                                  | Screens read storage                                                                                                                                                                                                                                                                                                   | Read through the port                                                                                                                                                                                                  | S                                      |
| 16  | Contact forms: screen files                                                                                                                                                             | Form-builder plugin and Lexical types                                 | Screens typed by a Payload plugin                                                                                                                                                                                                                                                                                      | Our own form types and a mapper                                                                                                                                                                                        | M                                      |
| 17  | Accounts `AccountMenu`                                                                                                                                                                  | Adapter kit (`adminRoutes`)                                           | A screen imports the adapter side                                                                                                                                                                                                                                                                                      | Admin address passed as a prop                                                                                                                                                                                         | S                                      |
| 18  | `cms/` files: AI agent access, Accounts, Contact forms, Email verification, News                                                                                                        | Payload request and operations                                        | The flow lives in the hook, typed by Payload. Email verification and Contact forms have almost no use cases                                                                                                                                                                                                            | Hooks, endpoints and tools become thin; flows become use cases; storage moves to `data/`                                                                                                                               | L (the largest)                        |
| 19  | `data/` files (Accounts, Site pages, AI agent access)                                                                                                                                   | Next.js, React                                                        | Storage code also does cookies, headers and caching, so a second storage adapter would copy it                                                                                                                                                                                                                         | A separate request-and-cache adapter                                                                                                                                                                                   | M                                      |
| 20  | `cms/` hooks (Directory, Events, News, Site pages)                                                                                                                                      | `next/cache`                                                          | The Payload adapter calls Next.js                                                                                                                                                                                                                                                                                      | Done (#1765): the hooks announce through the kernel's "content changed" port; a Next.js adapter at the app edge refreshes the pages                                                                                    | S                                      |
| 21  | Relation fields in source files and plugin-made types                                                                                                                                   | Another area's content type                                           | Undeclared data links: News and AI agent access → `categories` (Events', the "this week" block's and the archive block's are declared, #1778, #1828, #1912); Site pages → `posts` and `forms` (the form block); News and AI agent access → `users`; News's search → `events`; the shared link field → `pages`, `posts` | `categories` become the shared categorized trait (1.7), so those links point at the content base, not at an area; the rest become declared data links: the owner publishes a reference type                            | M                                      |
| 22  | News `cms/populateAuthors.ts`, `cms/searchSync.ts`; Site pages `data/documents.ts`; AI agent access `cms/oauth/authenticateBearer.ts`, `data/oauth/clients.ts`, `data/oauth/context.ts` | `categories` (the content base's); Accounts's `users`; News's `posts` | One area queries another's table                                                                                                                                                                                                                                                                                       | Categories are read through the content base's port; for `users` and `posts`, the owner exposes the read and the app shell joins them                                                                                  | S                                      |
| 23  | AI agent access: `cms/tools/*`, `cms/mcp.ts`, `cms/agentViews.ts`, `cms/runOutcomes.ts`, `domain/publishRule.ts`, `domain/suggestion.ts`                                                | `events`, `posts`, `categories`                                       | One area hard-codes and writes another's content types                                                                                                                                                                                                                                                                 | Events and News each expose a suggestion contract; categories are set through the categorized trait                                                                                                                    | L                                      |
| 24  | Design system: `AdminBar.client`, `LivePreviewListener.client`, `mediaProps.ts`                                                                                                         | Payload packages, generated `Media`, adapter kit                      | The UI kit knows the CMS                                                                                                                                                                                                                                                                                               | Admin bar and live preview move to the adapter kit; `Media` takes our `ImageRef`                                                                                                                                       | S                                      |
| 25  | Design system `showcaseRegistry.ts` (generated)                                                                                                                                         | Rich-text files                                                       | The only UI-kit-to-rich-text edge                                                                                                                                                                                                                                                                                      | Done (#1766): generated beside the showcase in `developer/app/showcase/`, and the scan counts no generated file                                                                                                        | S                                      |
| 26  | Rich-text adapter                                                                                                                                                                       | Payload runtime, generated block types                                | Block schema and block renderer share a folder                                                                                                                                                                                                                                                                         | Split: schema to the adapter kit; renderers take plain props                                                                                                                                                           | M to L                                 |
| 27  | SEO service `generateMeta.ts`                                                                                                                                                           | Generated types, adapter kit                                          | A service typed by stored documents                                                                                                                                                                                                                                                                                    | Takes our own metadata input type                                                                                                                                                                                      | S                                      |
| 28  | App shell: preview route                                                                                                                                                                | Payload runtime                                                       | A route queries Payload                                                                                                                                                                                                                                                                                                | Goes through Site pages and News                                                                                                                                                                                       | S                                      |
| 29  | App shell: the page for any address, the sitemap, the preview and seed routes, the proxy                                                                                                | Adapter kit (`documentHref`, `roles`, `isSeedEnabled`, `adminRoutes`) | The shell imports the adapter side                                                                                                                                                                                                                                                                                     | Pure parts move to the kernel                                                                                                                                                                                          | S                                      |

Not on the list, on purpose: the seed (a dev tool, stays an exception); `zod` in domain files (a
listed pure library); Next.js in the design system and in `actions.ts` (both are the presentation edge).

#### 3.2 Target: connections that should exist

Every area gets ports, including the small ones.

| Port (in `domain/` or the kernel)                                                                                            | Who uses it                                                    | Who implements it today                                                                  | Replaces      |
| ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------- |
| A storage port per area that has `data/`: Events, News, Site pages, Directory, Accounts, AI agent access, Email verification | That area's use cases                                          | The area's `data/` (Payload)                                                             | 12, 14, 15    |
| Storage ports for Contact forms                                                                                              | New use cases lifted out of its hooks                          | A new `data/` (Payload)                                                                  | 18            |
| Plan source (Roadmap)                                                                                                        | Roadmap use cases                                              | `data/`                                                                                  | 12            |
| Request context: draft flag, who is asking                                                                                   | Use cases, as an argument                                      | The app shell reads Next.js and passes it; the viewer type is built (`viewer.ts`, #1857) | 8             |
| Background tasks ("after the response")                                                                                      | Accounts use cases                                             | The Next.js adapter in `platform/service` (`nextBackgroundTasks`, #1835)                 | 8             |
| Per-request memo                                                                                                             | Applied in `server.ts`                                         | A React adapter in `platform/service` (`requestMemo`, #1858)                             | 9             |
| Content changed                                                                                                              | Storage adapters and hooks announce; the cache adapter listens | A Next.js adapter                                                                        | 20            |
| Session and cookies                                                                                                          | Accounts use cases                                             | A web adapter split from `data/`                                                         | 19            |
| Authorization server                                                                                                         | AI agent access use cases                                      | The OAuth library adapter                                                                | 13            |
| Email sender                                                                                                                 | Email verification, Accounts, Contact forms use cases          | The email adapter                                                                        | 18            |
| `HumanVerifier` (exists)                                                                                                     | Accounts, Contact forms, Email verification                    | `platform/turnstile`                                                                     | already right |
| `ChartAdapter` (exists)                                                                                                      | `Chart`                                                        | css, text, visx adapters                                                                 | already right |
| Categorized trait and tags (the shared content base, 1.7)                                                                    | Events, News, Site pages, AI agent access                      | The Payload adapter kit                                                                  | 21, 22        |
| Account reference (Accounts contract)                                                                                        | News, AI agent access                                          | Accounts                                                                                 | 21, 22        |
| Suggestion intake (Events and News contracts)                                                                                | AI agent access                                                | Events, News                                                                             | 23            |
| `ImageRef` (our type), `RichTextValue` (opaque)                                                                              | Every area                                                     | Built by the adapter kit (`toImageRef` exists); read only by the renderer                | 1, 5, 24      |
| Permission rules: what each role may do (1.8)                                                                                | Use cases, and Payload's access checks as a second lock        | The Payload adapter kit answers through them (built, `permissions.ts`, #1857)            | new, from 1.8 |

**What replaces the accepted cost in decision 0002.** That record said: no repository layer, use
cases call `data/` directly, and swapping Payload means rewriting `data/`. This record keeps the good
half and replaces the other:

- Kept: no generic `Repository<T>`. Ports are named for what the use case needs (`findUpcoming`,
  `getBySlug`), as `data/` functions are today.
- Replaced: use cases depend on the port, not on `data/`. `server.ts` binds one to the other. A second
  adapter can then stand in without touching the core.
- Decision 0016 stands: a plain read still gets no pass-through use-case file. It is the bound port method.

**How an area moves onto its storage port, as Events did first (#1777).** The port is a type in
`domain/ports.ts`, in the use cases' words and only what they call; it promises what a visitor may
see, so drafts stay inside the adapter. A use case takes the port as its first argument. The
adapter's queries implement it in `data/`. `data/adapter.ts` is the one `data/` file the entry
files import, and it exports one value, the area's adapter, typed by an adapter type in
`domain/ports.ts`: its stores (Events: the visitor's store and the editor's preview store) and the
translators of stored content the root wires in. `server.ts` binds it to the use cases, with
React's per-request memo (keyed by value) and Next.js's draft mode choosing the preview store, and
exports the bound functions. What crosses the port back is in the kernel's words too (#1826):
paging results are `FeedPage` and `FeedMore` (`items`, `page`, `pageCount`, `total`, `pageSize`,
`nextCursor`), and ids are the kernel's `ItemId` (`src/platform/lib/itemId.ts`), text the core
only hands back and compares, never a number it can do arithmetic on. The adapter translates at
the edge (`toItemId` and `toStoredId` in the adapter kit's `storedId.ts`), and an id that is no
stored id names nothing rather than failing. The core builds no page address, screen prop or visible label and reads
no clock either (#1827): a use case takes `today` as an argument, which the composition root
(`server.ts`, `actions.ts`) reads, and answers in the area's own types, from which `ui/` makes the
links, labels and props. An in-memory fake in `testing/` and one contract suite,
run against both, prove the two stores agree. The area then clears its entries from the lint
baseline (2.4) and joins `PORTED_AREAS`, so CI refuses any baseline entry for it: lint holds it to
L3, L4 and L12 with no exceptions.

**How an area moves onto the categorized trait, as Events did (#1778).** Its use cases take the
kernel's `CategoryStore` (`src/platform/lib/categorized.ts`) beside the area's own port and read
categories only through it; the area's adapter binds the adapter kit's `payloadCategoryStore` to the
same Payload, as one more member of the adapter type, so its `data/` and `cms/` query no category
(D3). Each of its relation fields to categories gets a row in the adapter kit's `DATA_LINKS`
(`src/platform/payload/categoryLinks.ts`, D2): the content type's slug, the field's path as the data
model names it (`categories`, `layout{archive}.categories`, `rows[].category`) and the base's type.
A block one area defines inside another area's content type is declared the same way, from the
content type that stores it: the base owns the target, so it declares every link to it, whichever
area's code made the field (Events' "this week" block in Site pages' layout,
`layout{eventsThisWeek}.rows[].category`, #1828). The rows are Payload's vocabulary, so they stay out of the kernel. The scan reads that list as
written, and tests check it reads exactly the list the code holds and resolve each row with the
scan's own path function on the loaded config. A declared link may still be populated by Payload
when the area reads its own content (Events' cards get category titles that way): that is the data
link at work, not a D3 read. The trait's contract suite (`src/platform/lib/testing/`) holds the fake
and the Payload store to the same behavior.

**How a hook announces a change, as the four did (#1765).** The Content changed port is a kernel
type (`src/platform/lib/contentChanged.ts`): a change names the area, the kind of content, the item
(its slug, or its stored id for content listed on one page) and, after a published rename, the slug
visitors knew. Each area names its kinds once in `domain/contentKind.ts`. The adapter kit builds the
hooks (`contentChangeHooks.ts`): one for content with drafts and its own address, one for content
listed on one page; both skip a save with `disableRevalidate`. A collection that announces is a
factory taking the port, and `payload.config.ts`, the composition root, binds the Next.js adapter
(`src/app/nextContentChanged.ts`), the one place that knows which pages and cache tags show each
kind. It takes the two adapter-kit helpers it needs (`documentHref`, `expireCacheTag`) from the root,
so the app shell imports no adapter kit (G10). Lint refuses Next.js and React in `cms/`.

**How a use case hands off work after its answer, as Accounts did (#1835).** A framework helper a
use case calls is a port too. The Background tasks port is a kernel type
(`src/platform/lib/backgroundTasks.ts`): `run(name, work)` runs the work once the answer has gone
out, and a failure is logged under the name and never reaches the caller. A use case takes it as an
argument, beside the robot check, and imports no `next/server`; the entry files (`server.ts`,
`actions.ts`) pass the Next.js adapter (`nextBackgroundTasks` in `src/platform/service`), which wraps
`after()` and runs the work through `runUseCase`. Use-case tests pass the queued double
(`src/platform/lib/testing/queuedBackgroundTasks.ts`), which holds the work until the test runs it,
so they still prove what happens before and after the answer.

**How a port answers, as Accounts' password flows did (#1838).** A port's methods answer with
outcomes in the core's words (`signed-in` or `refused`, `set` or `invalid-link`), never the
store's error, so a use case never reads Payload's errors or statuses. The adapter translates them
at the edge (Accounts: `data/failures.ts`, used by `data/adapter.ts`) and throws on only a failure
on its own side, which the use case answers as a server error, the one failure it logs. Where the
store's engine keeps sessions (Payload's auth: hashing, sessions, the lockout, reset tokens, §5),
the port says whose account a step acts on, the session's own, and the store reads it, never the
caller. The contract suite runs each browser's sign-in as its own, so the fake keeps sessions per
browser as Payload keeps its auth cookie.

**How a use case's read is shared within a request (#1858).** React's `cache` is a framework
feature, so a use case never calls it. The Per-request memo is applied where the use case is bound:
`oncePerRequest` (a function of no argument or of plain values) and `oncePerRequestByValue` (a
function of one plain object, keyed by its JSON, so two equal questions share one read) in
`src/platform/service/requestMemo.ts`, imported only by an entry file (`server.ts`). Events binds
its filter menu, its event by address and its window read this way; the use cases stay plain
functions that a test calls without a request.

**How AI agent access files a suggestion, as the Suggestion intake port says (#1870).** The port is a
kernel file (`src/platform/lib/suggestions.ts`), not one per area: Events and News each bind the
same contract, and AI agent access takes it as an argument and writes no `events` or `posts` row
itself (D3). It has three parts in the site's words: the intake for new items (`readBody`,
`findStored`, `store`, `hold`), the review desk for an item the owner names (`read`, `publish`,
`takeBack`, `saveDraft`) and the published items the run log reads (`fromRuns`, `among`). The rules
that decide whether to publish, take back or revise stay in AI agent access's `domain/`. One suite
(`src/platform/lib/testing/suggestionsContract.ts`) holds every store to the port, and the in-memory
fake (`testing/inMemorySuggestions.ts`) runs it.

#### 3.3 How the scanner derives the two layers

**Step 1: classify.** One function gives every file `{ group, area, layer }` from its path (the
tables in 1.6 and 1.4), and every package a family (Payload, Next.js, React, pure, UI library, other).

**Step 2: read imports** with the TypeScript compiler: every import, relative ones included, with a
value-or-type flag. Today's scanner misses both.

**Step 3: apply the rule table.** Each rule from section 2 is a row: who, to whom, which import kind,
and the id of its replacement; each new rule carries its matcher in the model file. An import that
matches a new rule becomes a **to remove** finding, carrying the rule id, its mark, the file, the
target and the replacement, and every line of the map gets a status: **allowed**, or **to remove**
with the rules it breaks and the files that break them. The scan prints a count per rule and per
area; findings never fail it (the ratchet of 2.4 comes in phase two). One place (an import, a
call, a field) can violate several rules, so the scan gives violations and distinct locations side by
side, with how many are quick fixes. A file git ignores or a generator wrote is not counted: its
imports change in its generator. The build guard `server-only` in a use case is an L3 violation
tagged as a quick fix: lint keeps client code from importing a use case, and the guard stays in
`data/` and `server.ts`; L1 and L6 do not count it.
An import is counted once per imported file, however many statements name it. The seed counts for no rule.

**Step 4: the checks that are not imports**, each still a rule, not a list:

- D2: a `references` line in the data model whose two ends have different owners and that the owner's published contract (section 2.3) does not declare. A link becomes allowed once its contract declares it. The scanner already has the owners; the declaration is read from the owner's contract. The content base owns its types (`categories`), whatever area's code defines them today. Any other content type is owned by the area that holds it. No area owns media or Payload's own types.
- D3: a Payload operation in a `data/` or `cms/` file on a content type that another area owns, or that belongs to the shared content base (such as `categories`) and is reached other than through the base's port. The compiler reads the content type from the type of the operation's `collection` (or a global's `slug`), however the argument is built (a literal, a spread or a call's result), so a variable or a type parameter counts by what it can hold, and a helper that takes any collection names none. A call on two content types counts once for each. A relation field (`relationTo`) only declares a data link: it is D2's, not D3's.
- L2: an object shaped as Local API arguments (`overrideAccess`, or a `collection` with a `where`) in a `domain/` file. Mirror types of stored rows and slug constants are not seen; item 6 lists them by hand.
- L8: a call of a Payload operation (a method of Payload's Local API, or any call on `payload.db` or `payload.jobs`) in a `cms/` file. Logging through `payload.logger` is not one.

**Step 5: derive the target.** Every rule names its replacement, so each to-remove line produces its
**to build** line: a use case that imports `data/` gives "use cases → the area's storage port" and
"data access implements the port". A cross-area field gives "consumer → owner's contract". One test
holds the model honest: every to-remove line has a replacement, or says "delete".

**Step 6: notice when it's done.** A to-remove line clears only when the original rule violation is
gone (for L4, when the use case no longer imports `data/`), whether or not a new port or adapter line
exists. A port and an adapter that exist beside a remaining direct import do not hide it. The
matching to-build line becomes a real line when the port exists in code and is used. Nobody edits a
list.

The only hand-written part is the handful of ports with no import behind them yet (content changed,
request context), kept in the model file. Hidden couplings that no rule can see
(item 3) go in the note's existing `depends-on` relationships.

---

### 4. Naming and labelling

One vocabulary for docs, notes, the knowledge layer and the map. Payload's own names stay where they
are clear: collection, global, block, field, hook, draft.

| Thing                                           | Use                                                                                                                              | Don't use                                                                                    |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The site                                        | Sprecher East                                                                                                                    | any abbreviation                                                                             |
| Top-level groups                                | Business areas, App shell, Shared kernel, Design system, Platform services, External systems and libraries, Governance, Delivery | "How we work"; "platform" for three different things; "infrastructure"; "libraries and jobs" |
| A unit under Business areas                     | business area (in prose: "the Events area")                                                                                      | "module" for the concept. `src/modules/` stays the folder name                               |
| Area names                                      | Events, News, AI agent access, Site pages, Directory, Contact forms, Roadmap, Accounts, Email verification                       | folder names in prose                                                                        |
| Layer names                                     | Domain rules, Application layer, Data access, CMS schema, Screens (a file in the application layer is a use case)                | "presentation layer", "adapters layer" as labels; "Use cases" as the layer's name            |
| Entry files                                     | contract (`index.ts`), composition (`server.ts`), server actions (`actions.ts`), CMS registration (`cms.ts`)                     |                                                                                              |
| The inside                                      | the core                                                                                                                         | "business logic"                                                                             |
| A core-owned interface                          | port                                                                                                                             | "repository", "service interface"                                                            |
| Code that implements or calls a port            | adapter. "Payload adapter", "Next.js adapter"                                                                                    | "infrastructure"                                                                             |
| `src/platform/payload`                          | Payload adapter kit                                                                                                              | "shared Payload code"                                                                        |
| `src/platform/richtext`                         | Rich-text adapter                                                                                                                |                                                                                              |
| Shared pieces every content type is built from  | trait; the shared content base                                                                                                   | "base class", "mixin"                                                                        |
| A relation field to another area's content type | data link                                                                                                                        | "foreign key", "coupling"                                                                    |
| Line status on the map                          | **allowed**, **to remove**, **to build**, **broken**                                                                             | "watch", "amber", "debt"                                                                     |

**Line kinds on the map** (existing kinds stay; two are added):

| Kind             | Meaning                                                      |
| ---------------- | ------------------------------------------------------------ |
| contains         | Structure: group → area → layer → part                       |
| uses             | An import                                                    |
| reads, writes    | Code touches a content type                                  |
| references       | A field points at another content type                       |
| implements (new) | An adapter fulfils a port                                    |
| binds (new)      | An entry file or composition root joins a port to an adapter |

**Glossary**

- **Adapter.** Code that translates between the core and one outside thing. Driving adapters call the core; driven adapters are called by it.
- **Anticorruption layer.** A translation layer that stops an outside model's shapes spreading into ours. Here: the mappers in `data/`.
- **Bounded context.** A part of the system with its own model and words. Here: a business area.
- **Composition root.** The one place where parts are joined. Here: `src/app`, `payload.config.ts`, and each area's `server.ts`.
- **Conformist.** Using an outside model as it is, with no translation. Allowed only where declared (rich text; Payload's sign-in and editing screens).
- **Content base.** The small shared set of data every content type has, such as tags. Traits add the rest.
- **Core.** Domain rules, the application layer and the shared kernel.
- **Customer/supplier.** One area provides something another needs, and the provider's contract is the agreement.
- **Data link.** A stored reference from one area's content type to another's.
- **Opaque type.** A value the core carries but never looks inside.
- **Open host service.** A documented way in that many callers use. Here: the MCP tools; Accounts's `getCurrentUser`.
- **Port.** An interface the core owns, describing what it needs from outside.
- **Published language.** The shared, documented types two areas talk in. Here: what an area's `index.ts` exports.
- **Shared kernel.** A small set of types and helpers several areas agree to share. Changes need care because everyone depends on it.
- **To remove / to build.** A connection that exists and should not / should exist and does not yet.
- **Trait.** A small, reusable piece of content behavior with its own data and rules (publishable, scheduled, located, categorized, authored). Content types are composed from traits.

---

### 5. Later phases (outline)

Phase one is this record and the work that follows from it: the architecture docs, the area notes,
the model file, the lint config reading it, the scanner and the map layers. It adds the model file
and its tests, relabels docs and the map, and turns the already-clean rules into lint errors. No code
under `src/` moves or changes behavior. The later phases change code, each as its own issues.

**Phase two: a clean kernel.** Our own `ImageRef`, built by the adapter kit's existing `toImageRef`; `RichTextValue` opaque; our
own slug helper; Payload-shaped helpers out of the kernel; `cn` to the design system; the shared
content base and its first traits. It has the smallest reach, and it clears G6 and G9 from the lint
baseline (they have been errors with a baseline since #1820).
Items 1 to 5, 24, 27. Also from phase two:

- **The ratchet** (2.4): a committed scanner baseline of connection identities, with a CI check; a new
  to-remove connection fails, and the baseline only shrinks. ESLint suppressions stay as the coarse
  lint-side layer.
- **A refactoring skill** (core interface, adapter, binding), written from the first real refactor,
  not in advance.
- **An audit of the agent skills:** each follows the published
  [Agent Skills specification](https://agentskills.io/specification), linked and not reinvented; each is written as positive
  guidance with its reasons; each has evals; overlapping skills are merged and obsolete ones retired.

**Phase three: Next.js and React out of the application layer.** The page passes the draft flag; a background-task
port; per-request memo at binding; redirects decided by screens. Use cases then need no
`server-only`, which is what lets a CMS hook call one. Items 8, 9, 11.

**Phase four: storage ports.** Pilot on Events (6 use cases, clear rules), with an in-memory adapter
used by its tests. Then News, Site pages, Directory, Roadmap, then Accounts last (the largest: 16
use-case files, and sign-in is Payload's own). Turn on L4 under the ratchet. Items 10, 12, 14, 15, 19.

**Phase five: flows out of CMS hooks.** Email verification first (small, self-contained), then
Contact forms, Accounts hooks, then the AI agent tools. Items 13, 18 and 20 (20 is done, #1765).

**Phase six: cross-area contracts.** The account reference; the suggestion intake for Events and News;
declared data links. Items 21, 22, 23.

**Phase seven: design system and rich text.** Admin bar and live preview to the adapter kit; block
schema split from block renderers. Items 24 and 26 (item 25 is done).

**Phase eight: a second adapter as proof.** The in-memory adapter from phase four, promoted to a full
contract test suite that both adapters pass. Then, optionally, one area read from a plain database or
a remote storage service, as a showpiece.

**Honest limits.**

- Ports make the core and the public screens independent. The admin screens, drafts and versions,
  access functions, sign-in and the plugins (forms, search, MCP, redirects) are Payload features we
  use, and another store would mean rebuilding them.
- Access rules are a known gap in the plan: today "who may read this" is partly Payload's access
  functions. Phase four must state each rule in the domain (1.8) and keep Payload's check as a second lock.
- The phases are an order of work, not a promise of dates. Each phase's issues are filed when it starts.

---

### 6. Decisions

The draft closed with eight open questions. The owner answered them on 2026-12-04 (voice call,
summarized on the issue). The numbers and order are the draft's; further decisions follow.

1. **How far "independent of Payload" goes.** The business core and the public pages are free of
   Payload. Sign-in and the editing screens stay Payload's, used through our own interfaces. Roles and
   the rules for what each role may do are our own domain model, the same under any CMS; Payload's
   access checks are a second lock that applies those rules (1.8).
2. **Who owns categories.** No area does. Categories are a shared "categorized" trait in the shared
   content base, so News does not own them (1.7).
3. **Whether a new to-remove connection fails CI.** Yes, from phase two. Existing ones sit on a
   recorded baseline that can only shrink, kept by ESLint's built-in bulk suppressions. After review
   the team strengthened this to a committed scanner baseline of connection identities with a CI
   check, keeping the suppressions as the coarse lint-side layer, because suppressions count
   violations per file and rule, not per connection (2.4). The owner may drop the addition. The
   lint-side layer came first, before phase two, on the owner's decision of 2026-12-08 (#1820); the
   scanner baseline still waits for phase two.
4. **The second adapter.** In-memory first, which also serves the tests; a remote storage service
   later as the showpiece (phase eight).
5. **Ports for every area.** Every area gets ports, including the small ones (1.4). Taken as
   recommended; the owner may override.
6. **The map's names for the two layers.** "To remove" and "To build", with "allowed" and "broken"
   for the other two states (section 4). Taken as recommended; the owner may override.
7. **Accounts and Email verification.** Two areas, as the folders are (1.3). Taken as recommended; the
   owner may override.
8. **The intelligence pipeline.** Not a tenth business area: it is its own container, a customer of
   AI agent access, and sits under Delivery (1.3, 1.6). Taken as recommended; the owner may override.

#### Further decisions

The owner added these in the same call.

- **Content model.** Content types are composed from small traits (publishable, scheduled, located,
  categorized, authored and so on), not inherited from one base type. Tags belong to the shared
  content base, so every content item can be tagged. A new trait exists only when it brings its own
  data and rules; a difference that is only a label is a tag or category value (1.7).
- **Top-level naming.** "How we work" is replaced by two groups: Governance (decision records,
  guidelines, agent rules) and Delivery (agent skills, AI agents, role guides, process documents, CI
  workflows, scheduled tasks), so the top level has eight groups. Each document folder is its own
  area, subfolders nested, and a test caps how many parts any node holds (1.2).
- **Agent skills.** Skills follow the published Agent Skills standard, linked and not reinvented.
  They are written as positive guidance with reasons, each has evals, and an audit merges or retires
  what overlaps. A refactoring skill is written in phase two, from the first real refactor (section 5).
- **Design ideas are suggestions.** Where established practice settles a question, the team decides
  and records the reason.

## Consequences

- **Easier:** a second storage adapter can stand in without touching the core; the in-memory one makes
  tests fast; every area is checked by the same rules; the map shows what is wrong today and what is
  planned, from one model.
- **Harder:** more files and more indirection than the code has now, chosen on purpose for the showcase
  and recorded here. Section 3.1 is a long list; the largest items (12, 18, 23) are many pull requests.
- **Limits:** the admin screens, drafts, versions and plugins stay Payload's (section 5).
- **Decision 0002** is superseded in part: its accepted cost is replaced (3.2). Its choice of no
  generic `Repository<T>` stands. **Decision 0016** stands.
- Phase one adds tooling, docs and map changes only: no code under `src/` moves or changes behavior.

## Links

[The decision-record issue](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/1693);
decisions [0002](0002-no-repository-layer.md), [0008](0008-compose-modules-at-the-app-level.md),
[0013](0013-cms-content-through-mappers.md), [0016](0016-one-service-helper-no-pass-through-use-cases.md),
[0018](0018-charts-behind-our-own-port.md), [0019](0019-knowledge-layer.md);
[architecture](../README.md); `eslint.boundaries.config.mjs`; `scripts/knowledge-map/`; `developer/app/map/`.

**Sources**

- C4 model, diagrams: <https://c4model.com/diagrams>
- C4 model, components: <https://c4model.com/abstractions/component>
- Context mapping patterns (ddd-crew): <https://github.com/ddd-crew/context-mapping>
- Bounded context (Fowler): <https://martinfowler.com/bliki/BoundedContext.html>
- Hexagonal architecture (Cockburn): <https://alistair.cockburn.us/hexagonal-architecture/>
- The clean architecture (Martin): <https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html>
- Nx, tagging boundaries in two dimensions: <https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions>
- Backstage system model: <https://backstage.io/docs/features/software-catalog/system-model/>
- dependency-cruiser: <https://github.com/sverweij/dependency-cruiser> and its rules reference, <https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md>
- ArchUnit user guide (freezing rules): <https://www.archunit.org/userguide/html/000_Index.html>
- ESLint bulk suppressions: checked in the installed ESLint 9.39.4 (`--suppress-all`, `--prune-suppressions`); docs at <https://eslint.org/docs/latest/use/suppressions> (not opened when the draft was written)
- eslint-plugin-boundaries 7.4.5: the installed README and the repo's own config
- Agent Skills specification: <https://agentskills.io/specification>
- In the repo: `docs/architecture/README.md`, decisions 0002, 0008, 0013, 0016, 0018, 0019; `eslint.boundaries.config.mjs`; `scripts/knowledge-map/`; `developer/app/map/`
