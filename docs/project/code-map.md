# Project facts: code map

Part of the [project facts](../project.md), split by topic so a task loads only the part its files need.

## Architecture

**Read [`docs/architecture/`](../architecture/README.md) before writing code.** It has the
target structure (one module per business area under `src/modules/`, shared code in
`src/platform/`, routes and composition only in `src/app/`), the dependency rules, where each kind
of code goes, naming [conventions](../architecture/conventions.md), the [glossary](../architecture/glossary.md),
the [data model](../architecture/data-model.md) and [decision records](../architecture/decisions/README.md).

Every business area has moved to that structure (#127), and lint fails on an import that breaks
its rules (#137). The Payload website template's folders are gone; the few exceptions (seed,
generated files) are listed in [`architecture/`](../architecture/README.md#exceptions).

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
