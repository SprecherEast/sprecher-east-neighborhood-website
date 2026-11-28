# Project facts

What the Sprecher East website runs on and how to work with it locally: stack, hosting,
environment variables, and known gotchas. It describes the system; the rules for changing it
are in [`AGENTS.md`](../AGENTS.md), and where code goes is in [`architecture/`](architecture/README.md).
Keep it current: a change that makes a line here wrong updates it in the same PR.

## Project Overview

Grassroots neighborhood website for Sprecher East (Madison, WI), live at https://sprechereast.com.
It is an unofficial, AI-assisted initiative (ground rules in [`AGENTS.md`](../AGENTS.md#ground-rules)).

**Repos:**

- Website (this repo, PUBLIC): `SprecherEast/sprecher-east-neighborhood-website` (the SprecherEast organization; moved from the owner's personal account)
- Strategy docs: `boulaajaj/sprecher-east-strategy` (PRIVATE, archived and read-only since #538; this repo is the source of truth)

## Current Stack

- **Framework**: Next.js 16 (App Router, TypeScript; Turbopack builds), React 19.2
- **CSS**: Tailwind CSS v4. Design tokens: the contract in `src/platform/theme/tokens.ts`, values in `src/themes/default/theme.css`, Tailwind mapping in `src/platform/theme/tailwind.css` (#146)
- **CMS**: Payload CMS v3 Website Template at `/admin` (self-hosted, SQLite `data/payload.db`). Editors can schedule a page, post or event to publish or unpublish: Payload's jobs queue runs it inside the app every minute (`jobs.autoRun`), and pages re-render at most every 10 minutes, so visitors see it within 10 minutes (decision 0011, #141)
- **Auth**: Payload native auth (Users collection with `auth: true`); roles `admin`, `editor`, `guest` (the default for new accounts), `resident` (a verified neighbour) and `agent` (#336, #520); the first account on an empty database is an `admin` (#354). Pages and server actions ask `src/modules/accounts/` who is signed in (`getCurrentUser`, `requireUser`, `requireRole`); sign-in (Payload's `login` helper from `@payloadcms/next/auth`), sign-out, password changes and forgot/reset password (Payload's `forgotPassword` and `resetPassword`, with a branded email linking to `/reset-password`, #269) are its server actions. Forgot password runs only from the site's page, behind the robot check and per-connection and site-wide limits, and Payload sends the email after the answer, so the time doesn't show whether an account exists (#282); Payload's REST and GraphQL forgot password answer 403, and `/admin/forgot` redirects to `/forgot-password`. Neighbours sign up on `/sign-up` (as guests) (linked from the header, the mobile menu and `/login` (#296), and offered on `/confirm-email` after a contact sender confirms) through Payload's `create` with `auth.verify`: the branded verification email links to `/verify-account`, and an unverified account can't sign in or get a reset email (#187). Verifying takes the Confirm button and the robot check on that page; Payload's REST verify answers 403, its GraphQL verify mutation is refused, and `/admin/users/verify/<token>` redirects to `/verify-account` (#303). Signing up again with an unverified account's email sends a new link, at most 3 times per 3 hours, counted on the account; a resent link asks the person to choose the password on `/verify-account` before the account opens, so a password from an earlier sign-up never activates (#289). A confirmation or verification link opened again after it was used says the email or account is already confirmed, with no Confirm button: both pages read the link's state when they open, changing nothing (#391). Google sign-in (#188, decision 0020) runs through `/auth/google` and its callback, with `openid-client`, on Payload's own session and cookie; it is on only when its keys are set. The identity is Google's subject (`googleSub`), never the email: a new Google address gets a verified `guest` account, and an account is never linked by its email. A sign-in lasts two hours (Payload's default `tokenExpiration`); ticking "Keep me signed in" on `/login` makes it last 7 days, then the person signs in again (#587)
- **Email**: `@payloadcms/email-nodemailer` over SMTP (Mailgun in production); logs to the console when `SMTP_HOST` is unset. Email addresses typed into public forms are confirmed by link (`src/modules/verification/`, #183): the link opens a page whose Confirm button also passes the robot check, so mail scanners that open the link confirm nothing (#303); a contact message's emails go out only once its sender confirms (#287). Unconfirmed messages and addresses are deleted after 48 hours, and a confirmed sender's contact data 12 months after their last message, by hourly tasks in Payload's jobs queue that run inside the app (`jobs.autoRun`, decision 0010)
- **Spam protection**: Cloudflare Turnstile on public forms and on the Confirm buttons of `/confirm-email` and `/verify-account`, plus size and rate limits (decision records in `docs/architecture/decisions/`)
- **Tests**: Vitest unit tests next to the code (`*.test.ts`, and `*.test.mjs` for the Claude Code hooks in `.claude/hooks/`, #446, the scripts in `scripts/`, #144, and the server scripts in `ops/`, #948), run with `npm test` and in CI (#139). Component tests (`*.test.tsx`) run in jsdom with Testing Library and axe (`expectAccessible` in `src/platform/ui/testing/`). A few tests send real REST and Local API requests to Payload booted on in-memory SQLite (`src/payload.config.protectedFields.test.ts`, #299). End-to-end tests (`e2e/*.spec.ts`, Playwright, #311) walk each account and contact flow on a phone and a desktop, with axe on each step, and `e2e/alignment.spec.ts` (#678) measures a seeded post of awkward cards at six widths and fails if matching parts of cards in a row aren't on one line, or if the legend under a captioned image starts above its caption or isn't as wide as the image (#658): `npx playwright test` starts `e2e/serve.mjs` (a fresh SQLite database, a production build, a local SMTP catcher the tests read links from, no Turnstile keys) and CI runs it as `End-to-end tests` (not required yet; a step decides whether the rest run: always on a push to `main`; on a PR that changes the UI, or the code the suite walks through (the accounts, contact and verification modules, the Payload config, the seed files it imports), unless its description gives a written `End-to-end exemption`; and always when the tests, their workflow or the gate's own rule files change; `.github/scripts/e2e-gate.mjs`, `scripts/ui-change.mjs`, #868). Where `next build` can't reach Google Fonts, `E2E_DEV=1` runs them against `next dev` instead. The passkey flows (`e2e/passkeys.spec.ts`, #1317) run against a second server (`node e2e/serve.mjs passkeys`, port 3997, its own database and mailbox, started by `playwright.config.ts` beside the first): `next dev` with `PASSKEYS_ENABLED=true`, because the production build on http://localhost can't have the switch on (the relying-party rule of decision 0021 refuses localhost in production, and stays as it is). They drive Chromium's virtual authenticator (`e2e/support/passkeys.ts`) on a phone and a desktop; the same server also runs the `sign in` accounts flows with the switch on. Its site-wide sign-up limit (20 an hour) caps how many tests may sign up there. The email field's autofill list isn't walked: the virtual device answers it at once, so the tests press "Log in with a passkey" instead, and autofill still needs a manual check on a real device. The run's build replaces `.next`, so build again before a local `npm start`
- **Unused code**: knip (`npm run knip`, config in `knip.jsonc`) finds files, exports and packages nothing uses; CI runs it on every PR (`Unused code (knip)`, not required yet, #445). A module's entry files are its contract, so their exports aren't reported
- **Duplicate code**: jscpd 4.3.0 (`npm run duplication`, config and ignore list in `.jscpd.json`) fails on a repeated block of 12 lines or more (and at least 30 tokens, so a run of blank or one-word lines isn't counted) in `src`, `intelligence`, `ops` (shell scripts too) and `scripts` (tests, migrations, seed, generated files, the gallery and `src/app/(payload)/`, which Payload generates and rewrites, are ignored; the last clones came down in #622, under #614); CI runs it on every PR (`Duplicate code (jscpd)`, not required yet, #611). The pure-JavaScript 4.x line is used on purpose, not 5.x, which is a prebuilt Rust binary
- **Knowledge note structure** (#1460): `npm run knowledge:structure` holds every note listed in `docs/knowledge/map.json` to `docs/knowledge/note-schema.json` (front matter, sections, paths, cap, index lines, code a note covers) and fails on any finding; CI runs it in `Knowledge sync` (required). `-- --write-index` rewrites the index lines, `-- --skeleton <type>` prints a new note. The code is in `scripts/knowledge-structure/`; why: decision 0022
- **System map data** (#1462): `npm run knowledge:map` scans every note, the generated reference, the skills, rules, workflows and scheduled tasks, and writes `docs/knowledge/graph.json` and `docs/knowledge/catalog.md`, which are build output: git ignores them and nothing commits them (#1581), so a pull request never carries map data. The graph holds typed nodes and relationships on layers, with each node's fields, path and watch-outs; every node but the site has exactly one `contains` parent, and the run fails naming a node that has none; a screen's `module` is the module that holds it, the one most screens under its first address segment import, while its `uses` relationships name every module it imports; a note listed in `map.json` whose file is missing is a gap. The catalog is the same, grouped, read on demand. `-- --check` only runs the scan and fails on scan errors, never comparing against a file: CI runs it in `Knowledge sync`; whatever needs the data (the map page build, #1463) runs the command first. `-- --extras` writes the change history and the dated open-issue snapshot to `.knowledge-map/` (never committed). The code is in `scripts/knowledge-map/`
- **Generated reference** (#714): `npm run docs:generate` loads the Payload config (no database, no server; `tsx` resolves the `@payload-config` alias) and writes one page per collection and global to `docs/reference/content-types/`: fields, access per operation, hooks by phase, drafts, with the file each function lives in. The reference is build output and not in git (#1594): `npm test`, `npm run dev`, `npm run build`, `npm run typecheck`, `npm run knowledge:structure` and `npm run knowledge:map` build it first when it is missing (`scripts/ensure-reference.mjs`), and CI builds it in `Knowledge sync` (required), which fails when the build fails. Never edit those pages by hand; `npm run docs:generate` rebuilds them (about 15 seconds; it loads the Payload config, which needs Node 22, so the CI jobs that build it use Node 22). The showcase's import map `src/platform/ui/showcaseRegistry.ts` is built by the same run and is the one built file that sits in `src/`, so it is ignored by git too (its test imports it today, and the showcase pages will). The code is in `scripts/generate-reference.mjs`, `scripts/content-types/` and `scripts/reference/`. The same command writes `docs/reference/endpoints.md` (route files, Payload Admin, server actions, the REST and GraphQL APIs, custom endpoints, the MCP endpoint), `mcp-tools.md` (each AI agent tool, its input, the collections it reaches and whether access is checked) and `jobs.md` (job tasks and runners, timed GitHub workflows, the server cron, the intelligence pipeline's schedule setting, Dependabot) (#1461), and each content-type page names its owning module. Scheduled tasks that live outside the repository are written by hand in `docs/knowledge/scheduled-tasks.md`
- **Rich Text**: Lexical editor with slash menu, toolbars, inline images, and custom blocks
- **Icons**: Lucide React
- **Payload docs for agents**: https://payloadcms.com/llms-full.txt (the whole Payload documentation in one file)
- **Hosting**: Hostinger VPS (Ubuntu 24.04, PM2 + Caddy)

## VPS / Hosting

- **VM ID**: 1371281
- **Hostname**: srv1371281.hstgr.cloud
- **IP**: 187.77.27.93
- **Domain**: sprechereast.com (live since 2026-10-17, see #103)
- **OS**: Ubuntu 24.04 with Docker
- **Plan**: KVM 1 (1 CPU, 4 GB RAM, 50 GB disk)
- **Deploy path**: /var/www/sprecher-east: the shared `.env.local`, `data/` and `public/media`,
  one folder per build in `releases/`, and `current`, the link to the live one (#245)
- **Process manager**: PM2 (process `sprecher-east`, config `ecosystem.config.cjs`; a pull request
  preview runs as `sprecher-east-pr-<number>` on its own port, [`ops/previews.md`](../ops/previews.md));
  Next listens on `127.0.0.1:3000` only (#118), so visitors reach it through Caddy
- **Web server**: Caddy (HTTPS on 443 and HTTP on 80, reverse proxy → `127.0.0.1:3000`); request
  body limit on the form endpoints (#124)
- **Analytics**: Umami (self-hosted, Docker, in `/var/www/umami`: Umami on `127.0.0.1:3100`, its
  Postgres database not published), installed by the deploy at `stats.<domain>` once the GitHub secret
  `UMAMI_ADMIN_PASSWORD` and the DNS record exist; the default admin password is replaced before
  Caddy exposes it (`ops/install-umami.sh`, #948, steps in [`ops/umami/README.md`](../ops/umami/README.md))
- **Backups**: daily, weekly and pre-deploy archives of the database, media and `.env.local` in
  `/var/backups/sprecher-east` (#148); restore steps in [`ops/README.md`](../ops/README.md)
- **Off-site backup**: weekly, the newest daily archive sealed to the owner's public key and uploaded to
  Google Drive with rclone, once the public key and the secret `OFFSITE_BACKUP_RCLONE_CONF` exist (#1332;
  how it works, the signal, restore: [`ops/offsite-backup.md`](../ops/offsite-backup.md))
- **Hostinger API**: Use `$HOSTINGER_API_KEY` env var for snapshots and management
  - API base: `https://developers.hostinger.com`
  - Snapshot endpoint: `POST /api/vps/v1/virtual-machines/1371281/snapshot`
- **SSH**: User `root`, port 22, key at `~/.ssh/id_ed25519_sprecher`
- **CI/CD**: every merge to `main` runs `.github/workflows/deploy.yml` from CI, once the required
  checks pass: GitHub Actions builds the release with the server's Node version, uploads it to
  `releases/<commit>`, and the VPS backs up, migrates, switches `current`, reloads PM2 and checks
  the site, switching back if it doesn't answer (#245). Rollback by hand: `ops/rollback.sh`.
  The server scripts are in [`ops/`](../ops/README.md)
- **Branches**: GitHub deletes a pull request's branch when the pull request merges (the repository
  setting "Automatically delete head branches", #1358). Turn it off by setting `delete_branch_on_merge`
  to false in the repository settings
- **Caddy config**: `/etc/caddy/Caddyfile`. Rules for editing it (never overwrite, back up,
  validate) are in [`guidelines/security-server.md`](guidelines/security-server.md#infrastructure-security)
- **Developer site** (#1459, #1530): `dev.sprechereast.com` serves the developer pages for the people building the
  site: the developer home page at `/`, the component showcase at `/showcase/` and, until #1541 removes it, the
  Storybook showcase at `/storybook/` (the system map, #1446, joins them). The pages are a second small Next.js
  project in `developer/` that exports plain files (`npm run developer:build`), built from the site's UI kit and
  theme; the site's own app holds no route for them. The files are in `/var/www/sprecher-east-developer`, served by
  the same Caddy through one block (`/etc/caddy/previews/developer.caddy`), open to everyone without sign-in and kept
  out of search engines; no app, database or secret is behind it. The production deploy builds them into each
  release and publishes them after the release is live, and a failure there never fails or rolls back the deploy
  ([`ops/developer-site.md`](../ops/developer-site.md)). A pull request preview never serves the developer pages; one
  that changes the Storybook showcase gets its own copy at `/showcase/index.html` ([`ops/developer-site.md`](../ops/developer-site.md#the-storybook-showcase-in-a-preview-1459))
- **Live domains**: `sprechereast.com` (HTTPS), `www.sprechereast.com` (redirects to it). The
  domain sends HSTS (`max-age` in `ops/caddy/hsts.caddy`, rolled out in stages; no
  `includeSubDomains` or `preload`), and plain HTTP to the IP on port 80 redirects to
  `https://sprechereast.com` with a 308 (`ops/caddy-https.sh`, #235)

## Architecture

**Read [`docs/architecture/`](architecture/README.md) before writing code.** It has the
target structure (one module per business area under `src/modules/`, shared code in
`src/platform/`, routes and composition only in `src/app/`), the dependency rules, where each kind
of code goes, naming [conventions](architecture/conventions.md), the [glossary](architecture/glossary.md),
the [data model](architecture/data-model.md) and [decision records](architecture/decisions/README.md).

Every business area has moved to that structure (#127), and lint fails on an import that breaks
its rules (#137). The Payload website template's folders are gone; the few exceptions (seed,
generated files) are listed in [`architecture/`](architecture/README.md#exceptions).

```
src/
  app/                 Next.js App Router: routes and composition only
    (frontend)/        Public routes (home, posts, events, faq, resources, roadmap, search, sign-up, login, account), the component gallery (`dev/`)
    (payload)/         Payload admin and API routes (generated; leave alone)
  modules/             One folder per business area
    accounts/          Who is signed in, sign-in and password flows, the users collection
    agents/            Agent access over MCP and the agents' run history
    contact/           Form safeguards, the form block
    directory/         FAQ, local resources, team members
    events/            Events and the upcoming rule
    news/              Posts, categories, search
    roadmap/           The public plan page, read from GitHub
    site/              CMS pages, page-builder blocks, heroes, header, footer, redirects, link groups
    verification/      Email confirmation by link, its collection and retention
  platform/            Shared by every module; imports no module
    analytics/         The Umami visit counter and the likely-human-click event
    email/             SMTP settings for password-reset and form emails
    lib/               Pure helpers: paging, roles, dates and the site timezone, URLs, `cn`
    payload/           Role checks, access functions, media collection, link field, default editor, publishedAt hook, admin components
    richtext/          The `RichText` renderer, the blocks inside rich text, plain-text conversion
    seo/               Page metadata and Open Graph helpers
    service/           `runUseCase` and `runAction`, the wrapper every use case and action runs in
    theme/             The theme contract (`tokens.ts`), its Tailwind mapping, theme options and decorations, light and dark mode providers
    turnstile/         The robot check (Cloudflare Turnstile): widget and server verifier
    ui/                The UI kit: `Button`, `Link`, `Media`, `LinkButton`, `JsonLd`, `Breadcrumbs`, `LoadMore`…
  endpoints/seed/      Seed data and script (exception)
  migrations/          Database migrations (generated)
  payload.config.ts    CMS composition: collections, globals, plugins
  proxy.ts             Next.js proxy (middleware)
```

## Key Files

| File                                                | Purpose                                                                                                                                               |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/payload.config.ts`                             | Payload CMS config (SQLite, collections, plugins)                                                                                                     |
| `src/app/(frontend)/globals.css`                    | Tailwind setup and base styles; imports the theme and its Tailwind mapping                                                                            |
| `src/themes/default/theme.css`                      | The default theme: every token's value in light and dark mode                                                                                         |
| `src/platform/theme/tokens.ts`                      | The theme contract: token names, and the contrast pairs `themes.test.ts` checks                                                                       |
| `src/modules/site/cms/pages.ts`                     | Pages collection with layout builder blocks                                                                                                           |
| `src/modules/news/cms/posts.ts`                     | News posts collection                                                                                                                                 |
| `src/modules/events/cms/events.ts`                  | Events collection (custom)                                                                                                                            |
| `src/modules/accounts/cms/users.ts`                 | Users collection with Payload native auth                                                                                                             |
| `src/modules/verification/cms/`                     | Email confirmations collection and confirmation service                                                                                               |
| `src/platform/payload/media.ts`                     | Media uploads with size variants                                                                                                                      |
| `src/modules/site/cms/`                             | Block, hero and link-group field configs, globals (the link field itself is `src/platform/payload/link.ts`)                                           |
| `src/modules/site/ui/`                              | Blocks, heroes, header and footer components                                                                                                          |
| `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` | The tab and home-screen icon: a placeholder house outline (#749); Next.js writes the `<link>` tags from these files, so the layout links none by hand |
| `src/platform/payload/roles.ts`                     | Role checks and access functions                                                                                                                      |
| `src/platform/theme/`                               | Theme contract and its test, Tailwind mapping, light and dark mode providers and init script                                                          |
| `ecosystem.config.cjs`                              | PM2 config for VPS (CommonJS: package is ESM)                                                                                                         |
| `eslint.boundaries.config.mjs`                      | Dependency rules as lint errors (#137)                                                                                                                |
| `eslint.theme.config.mjs`                           | Lint errors for raw colours in classes: components use theme tokens only (#146)                                                                       |
| `eslint.ui-kit.config.mjs`                          | Lint errors for raw `button`, `input`, `select` and `textarea` outside `src/platform/ui/` (#465)                                                      |
| `intelligence/`                                     | Intelligence agents: sources, prompts, schemas (#337), and the runner that runs them (`intelligence/runner/`, #364)                                   |

## Design Tokens

Colors, radius and dark-mode values are tokens: named in `src/platform/theme/tokens.ts`, valued in
`src/themes/default/theme.css`, and checked against the contract and WCAG AA by
`src/platform/theme/themes.test.ts` (decisions 0006 and 0012). The table of
light and dark values is in [`guidelines/nextjs-tailwind.md`](guidelines/nextjs-tailwind.md#design-tokens).

## Payload CMS Plugins

| Plugin       | Package                           | Purpose                                                    |
| ------------ | --------------------------------- | ---------------------------------------------------------- |
| Form Builder | `@payloadcms/plugin-form-builder` | Admin-configurable forms with submissions + email          |
| SEO          | `@payloadcms/plugin-seo`          | Meta title, description, OG image per content              |
| Search       | `@payloadcms/plugin-search`       | Indexed search collection for fast queries                 |
| Redirects    | `@payloadcms/plugin-redirects`    | URL redirect management for SEO                            |
| Nested Docs  | `@payloadcms/plugin-nested-docs`  | Parent/child hierarchy with breadcrumbs                    |
| MCP          | `@payloadcms/plugin-mcp`          | Agent access at `/api/mcp` with admin-made API keys (#336) |

## Local Dev Setup

```bash
npm install
cp .env.local.example .env.local   # fill in secrets (see Env Vars below)
npm run dev                         # → http://localhost:3000
# Visit /admin for first-time Payload admin setup (the first account created there is the admin)
```

## Env Vars (all secrets go in `.env.local`, never commit)

| Var                                                                                       | Purpose                                                                                                                                      |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `PAYLOAD_SECRET`                                                                          | Payload JWT signing (32+ random chars)                                                                                                       |
| `DATABASE_URI`                                                                            | `file:./data/payload.db`                                                                                                                     |
| `NEXT_PUBLIC_SERVER_URL`                                                                  | `http://localhost:3000` (dev) or production URL                                                                                              |
| `PREVIEW_SECRET`                                                                          | Draft preview URL signing                                                                                                                    |
| `SITE_TIMEZONE`                                                                           | IANA timezone for dates (default: `America/Chicago`)                                                                                         |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                                  | Robot check on public forms; set both, then rebuild (deploy needs both unless `ALLOW_NO_ROBOT_CHECK`)                                        |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID`                                                            | The site's ID in Umami (public); the visit counter loads only when set, then rebuild (redeploy); a value that is not a UUID stops the deploy |
| `TURNSTILE_ALLOWED_HOSTNAMES`                                                             | Extra hostnames a Turnstile token may come from (optional)                                                                                   |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_ADDRESS`, `SMTP_FROM_NAME` | Outgoing email; unset `SMTP_HOST` logs emails instead                                                                                        |
| `CONTACT_NOTIFY_EMAIL`, `CONTACT_EMAIL_FROM`                                              | Used by the seed only, for the contact form's owner notification                                                                             |
| `GITHUB_READ_TOKEN`, `ROADMAP_GITHUB_REPO`                                                | Plan page (optional): a read-only GitHub token lifts the 60 reads an hour limit; the repo to read (`owner/name`, default this one)           |
| `SEED_PASSWORD`                                                                           | Seed only: the demo user's password (random when unset)                                                                                      |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                                | Google sign-in (#188); on only when both are set                                                                                             |
| `PASSKEYS_ENABLED`                                                                        | Passkeys (#1313, decision 0021): on only when exactly `true`; off by default. Needs an https `NEXT_PUBLIC_SERVER_URL` on a domain name       |

System-level env vars (not in .env.local):

| Var                 | Purpose                                        |
| ------------------- | ---------------------------------------------- |
| `HOSTINGER_API_KEY` | Hostinger API for VPS snapshots and management |

## Known Gotchas

- **Row counts of lists in rich-text blocks** (#664): Payload's own array validator reads a number as the row count, and Admin's form state sends a list as its count (a half-built row holds only its `id`), so `entries: 2` passes `minRows: 2` and is stored as an empty list, and a native check leaves "at least 2 Rows" on screen after a row is added. The Timeline, Key facts and Fact tabs lists count their own rows (`rowsBetween` in `src/platform/richtext/editorial/rowCount.ts`): judged under `event: 'onChange'` too (Admin sends the rows or their count, so the reason shows under the field and clears when the last needed row is added; a value that can't be counted gets no opinion), and on the real save a number counts as no rows; never throws. `minRows` and `maxRows` stay on the field for the Add button
- **`admin` key on nested lists**: an array or blocks field inside a rich-text block gets no `admin` object from Payload, and one without an `admin` key crashes Payload's `isRowCollapsed` (`initCollapsed`) when saving. Give every array and blocks field in such a block an `admin` key (`factTabsBlockConfig.test.ts` and `chartBlockConfig.test.ts` check it)
- **npm installs**: Always use `--legacy-peer-deps` for Payload packages
- **Payload REST route**: `REST_GET(config)` — curried, NOT `REST_GET(req, config)`
- **Payload importMap**: Auto-generated on dev server start at `src/app/(payload)/admin/importMap.js`
- **`defaultSort`**: Must be on collection root, NOT inside `admin: {}`
- **`npx payload run` broken on Node v24**: Use direct node scripts instead
- **`graphql` package**: Must install separately from `@payloadcms/graphql`
- **`overrideAccess`**: Set it on every Local API call: `false` for what a visitor may see, `true` only where access must be bypassed, with a comment saying why. The seed's writes don't set it yet, and the header and footer are read with `overrideAccess: true` (#251)
- **`server-only`**: Server code outside the CMS config that queries Payload or reads cookies (utilities, `data/`, `use-cases/`, `server.ts`) starts with `import 'server-only'`, so a client component importing it fails the build. Collections, hooks and plugins never import it: the Payload CLI (`migrate`, seed) loads them outside Next.js, where it throws. Hooks use the `req.payload` they are given
- **Cache tags**: Expire them with `expireCacheTag()` from `src/platform/payload/expireCacheTag.ts`. Since Next 16, `revalidateTag` needs a second argument; the helper passes `{ expire: 0 }`, so the next visitor gets fresh content
- **`next build` skips the type check**: `next.config.js` sets `typescript.ignoreBuildErrors`, because CI's required Type-check step already checks types and the step timed out the deploy on the server (#246). CI runs `npx next typegen` before `npx tsc --noEmit`, so the route types in `.next/types` (page, layout and route handler exports) are checked too (#248). Run both locally; a green build alone doesn't mean the types are right
- **`Critical-CH` is sent to the admin only**: Payload adds it to every route for admin dark mode, and Chrome answers it on a visitor's first request by loading the page again, which drops the `#fragment` (a tab link opened the first tab, #1309). `next.config.js` keeps it for `/admin` only; the test is `src/app/criticalHint.test.ts`.
- **The release is built without content**: the deploy builds in CI against an empty database, so the server drops the prerendered pages before the switch and each page renders from the live database on its first visit (#245). `NEXT_PUBLIC_*` values come from the server's `.env.local` at build time; after changing one there, redeploy (Actions → Deploy to VPS → Run workflow)
- **Dependency audit exceptions** (#1285): the `Dependency Audit` job runs `npm run audit:prod` (`better-npm-audit`, level high, production only), which reads `.nsprc`: advisory ID, note, expiry date. It rejects an entry without a note or with an expiry more than 45 days out, ignores an entry after its expiry date, and fails if `.nsprc.js` or `.nsprc.cjs` exists. A new entry or a later expiry needs the owner's decision recorded on its issue; the issue and `.nsprc` hold the specifics and how to remove the entry. Overrides in `package.json` have no place for comments; their removal triggers are on their issues (#353)
- **Agents and MCP** (#336): agents use `/api/mcp` (Payload's MCP plugin) with an API key an admin creates in Admin (Agents → API Keys) for an `agent` account; the key is shown once and never goes in the repo or an issue. Runs are under Agents → Agent Runs. The plugin imports `typescript` at runtime, so `typescript` is a production dependency (the release prunes dev ones), and `package.json` overrides its `@modelcontextprotocol/sdk` and `zod` to patched versions; drop those overrides once the plugin ships them
- **Proxy**: `src/proxy.ts` (Next 16's name for middleware) answers 404 for junk paging URLs and malformed event category filters before they render (#119), and sends `/events?category=<slug>` to `/events/category/<slug>` (#122, decision 0015)
- **Upload URLs stay relative**: `getMediaUrl()` turns Payload's upload URLs (prefixed with `serverURL`) back into `/api/media/file/...`, so next/image treats them as local; since Next 16 it refuses remote URLs on private IPs such as localhost
- **Sign-in cookie is Secure in production**: the Users collection sets `auth.cookies.secure` when `NODE_ENV` is `production` (#234), so signing in (site and `/admin`) works over HTTPS only. Over plain http the browser drops the cookie; the IP on port 80 redirects to HTTPS (#235). `next dev` on `http://localhost` is unaffected
- **"Keep me signed in" is our code, not a Payload setting** (#587): `auth.tokenExpiration` is one value per collection and sets the token, the stored session and the cookie together, with no per-sign-in override in 3.91. When the box is ticked, `data/rememberedSession.ts` signs the token again for 7 days (`REMEMBER_ME_LIFETIME_MS`), extends that session's `expiresAt` with one `UPDATE` of its own row in `users_sessions` (never a write-back of the whole `sessions` list, which could undo a sign-out or lose a new sign-in; Payload deletes sessions past it at the account's next sign-in anywhere, which would end the remembered one early) and sets the cookie for 7 days. A Payload upgrade that changes sessions or `jwtSign` shows up in `rememberedSession.payload.test.ts`, which runs real Payload. `/admin`'s own sign-in form stays at two hours
- **Open the site at exactly `NEXT_PUBLIC_SERVER_URL`** (#281): Payload's `csrf` list is that one address, and it ignores the sign-in cookie on a request whose `Origin` isn't in it. Server actions always send `Origin`, so on `http://127.0.0.1:3000` with the URL set to `http://localhost:3000` you can sign in and load `/account`, yet the header keeps saying "Log In" (even after a reload), and changing the password says you're signed out. Use the same host and port. Don't add origins to `csrf` to hide it
- **Live Preview**: posts and events (#363) open their real page from the draft in Admin's Live Preview, refreshed on autosave by `LivePreviewListener` (`RefreshRouteOnSave`). A card preview is never shown inside a post or event page's layout (#532)
- **Draft Preview**: Requires `PREVIEW_SECRET` env var for signed preview URLs
- **Timezone**: Configured via `SITE_TIMEZONE` env var (default: `America/Chicago`). Use `startOfToday()` and `SITE_TIMEZONE` from `src/platform/lib/timezone.ts`. Never hardcode timezone strings or use bare `new Date().setHours(0,0,0,0)`. Day-only dates (midnight UTC) must be formatted with `timeZone: 'UTC'` to avoid off-by-one; `formatDateTime()` handles this automatically.

## Connected Tools

- **Slack** (MCP): sprechereast.slack.com, channel #sprecher-east-na (ID: C0AJ124LBB2)
- **Analytics**: Umami, self-hosted (see VPS / Hosting); the public site counts visits and, as a separate "likely human, not certain" event, clicks on buttons and outbound links (`src/platform/analytics/`, #950, #975)
