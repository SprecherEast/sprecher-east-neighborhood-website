# 0028: Load heavy client parts only where they are used: islands with one lazy entry, measured

- **Date:** 2026-12-14
- **Status:** Proposed. It becomes Accepted when the heavy-library lint rule (#2037) and the
  JavaScript budget gate (#926) both run as required checks on `main`.
- **Issues and PRs:** #2035 (this record), under the lazy-loading epic #2034, with #2036, #2037,
  #2038 and #926. Adds to [decision 0026](0026-architecture-model.md), the architecture model,
  without changing it; its Shared code file links here
  ([`0026-areas/shared.md`](0026-areas/shared.md)).

## Context

A neighbor's phone should download only the code the page in front of them uses. Next.js already
does much of this by itself: server components ship no JavaScript, each route gets its own client
chunks, and `<Link>` prefetches a route when the link scrolls into view. What the site did not
have was a rule for the parts that are heavy in the browser (tabs, maps, zoomable figures, a rich
editor, a client chart if one is ever needed). Each author decided alone, so a heavy part could be
imported by a template every page uses, and nothing failed when a page's code grew. An audit saw
the 2027 budget post load about 1 MB of script (recorded on #2034).

The owner's direction (2026-12-14, voice call, summarized on #2034): lazy loading becomes part of
the architecture model of decision 0026 (its C4 views, ports and adapters, area boundaries), done
the established, industry-standard way, and enforced by checks rather than only written down.

Two facts from the installed Next.js 16 docs shape the decision:

- A client component is split into its own chunk when **a client component** lazy-loads it.
  When a server component does it, Next.js does not split the client component's code
  (`node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md`, "Importing Client
  Components"; [online](https://nextjs.org/docs/app/guides/lazy-loading)), and `ssr: false` is an
  error in a server component ("Importing Server Components"). The Accounts area already follows this: its passkey
  loaders (`AddPasskeyLoader.client.tsx`, `PasskeyOfferLoader.client.tsx`) are client components
  that lazy-load the WebAuthn screens.
- Which client code reaches a page is decided by the bundler from the import graph, not by what a
  page happens to render this time. A shared template, such as the rich-text renderer whose
  editorial blocks import the tabs and the zoomable figure, can bring a heavy part to every page
  that uses the template. Reasoning about it is unreliable; measuring the build is not.

## What we considered

- **Native, used:** `next/dynamic` (Next.js's composite of `React.lazy` and `Suspense`, with the
  `loading` and `ssr` options), Next.js's own route splitting and `<Link>` prefetching,
  `experimental.optimizePackageImports`, `next/image` `preload` and `next/font` `preload`. Each is
  cited where the decision uses it.
- **`React.lazy` with `Suspense` directly:** it works in client components and is what
  `next/dynamic` wraps, but it has no `ssr: false`, and its placeholder needs a separate
  `Suspense` boundary. Two ways to do one thing would make the lint rule and every review check
  both, so the model uses one.
- **Route-level splitting only (change nothing):** Next.js already splits per route, but that does
  not help when a template every post uses imports a heavy part, which is the case the audit found.
- **Client-side loader and prefetch libraries** (Loadable Components and similar, Quicklink-style
  link prefetchers): they were made for setups without a framework splitter or prefetcher.
  `next/dynamic` and `<Link>` already do this inside Next.js's own manifests and router cache; a
  second prefetcher would duplicate that work outside them.
- **Module federation or micro-frontends:** they load separately deployed bundles at run time,
  for teams that release apart. The site is one deployable unit (0026, 1.1); federation would add
  a run-time loader, shared-version pinning and a second build for no gain in bytes.
- **An islands framework (Astro and the like):** "islands" is that architecture's name for a small
  interactive part in a page of static HTML. React server components give the same shape natively
  (server by default, client only where needed), so the model keeps the name, not the framework.
- **Loading every island when it scrolls into view:** hand-written observers for every part are
  extra code and extra waits. Kept only for a part whose measured weight is worth it.

## Decision

1. **Server components by default.** A client component only where a neighbor interacts, as
   0026's `ui/` layer already implies. Server-drawn charts stay server-drawn (decision 0018).
2. **A heavy client part is an island with one lazy entry.** It lives in its area's `ui/` or in
   the design system, as two files side by side:
   - `X.client.tsx`, the implementation (the repo's existing suffix for client components), the
     only file that may import the heavy library it needs;
   - `X.lazy.tsx`, the lazy entry: a client component (`'use client'`) that loads the
     implementation with `next/dynamic` and is the only thing the rest of the code imports.
     This is 0026's entry-file rule (G2) at the size of one component: one public door, the inside
     private.
3. **The lazy entry holds the part's space.** The server render stays on by default, so the
   content and its links are in the HTML before any script runs. Where the part can only run in
   the browser, the entry uses `ssr: false` with a `loading` placeholder that has the part's
   size, so nothing moves when it arrives (no layout shift). Options as documented in
   `node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md` ("Skipping SSR", "Adding a
   custom loading component").
4. **Heavy is measured, not guessed.** The budget gate (#926) reports each public page's client
   JavaScript from the production build. A part moves behind a lazy entry when it is a large share
   of a page that does not always render it, or does not render it on the first screen (#2038).
   A part every page shows at once gains nothing from a lazy entry and stays as it is.
5. **Route splitting and link prefetching stay Next.js's own.** No hand-written route prefetch.
   An island may start fetching its own chunk on a neighbor's intent (hover or focus on the
   control that opens it), as the repo's bundle-preload rule shows, where a measured wait
   justifies it.
6. **Barrel-style libraries load only what is used.** A library that exports many modules from
   one entry is listed in `experimental.optimizePackageImports` in `next.config.js`, unless
   Next.js already optimizes it by default (`lucide-react`, `date-fns` and others)
   (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/optimizePackageImports.md`).
7. **The first screen loads first** (#2036). The one largest picture on the first screen uses
   `next/image`'s `preload` (Next.js 16 deprecates `priority` in its favor; the docs also accept
   `loading="eager"` or `fetchPriority="high"` instead), and every other picture stays lazy, the
   default (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md`,
   `preload` and `priority`). `next/font` preloads only the font files the first screen uses:
   `preload` applies to every file in one font call, so faces that should not be preloaded go in
   a call of their own with `preload: false`, as `poppinsLatinExt` already does
   (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md`, `preload` and
   "Preloading").
8. **The core never knows.** Loading is a property of driving adapters (`ui/`) and the design
   system. `domain/`, `application/` and the shared kernel are untouched, and a lazy entry obeys
   the same layer rules as any client file (L9, L10: no `application/`, no `data/`).

### The C4 component view

Level 3 of 0026's zoom levels ([1.1](0026-architecture-model.md#11-zoom-levels-c4)), inside the
web application container, for one public page that holds one island. Drawn as a flowchart, as the
[architecture page](../README.md#system-map) explains: Mermaid's C4 syntax is still experimental.
Solid arrows are imports or calls; dashed arrows are what the checks watch.

```mermaid
flowchart TB
  neighbor(["Neighbor on a phone"])

  subgraph web["Web application (container): Next.js with Payload inside"]
    direction TB
    route["Route page<br/>app shell, server component<br/>src/app/(frontend)"]
    server["Server components<br/>area ui/, design system<br/>HTML only, no JavaScript"]
    light["Small client components<br/>buttons, forms<br/>in the page's own chunk"]
    entry["Island lazy entry · X.lazy.tsx<br/>'use client', next/dynamic<br/>placeholder holds the space"]
    impl["Island implementation · X.client.tsx<br/>its own chunk, fetched only<br/>when the entry renders"]
    lib["Heavy client library<br/>maps, zoom, editor"]
    core["Core: domain/, application/,<br/>shared kernel<br/>never knows about loading"]
  end

  nextjs["Next.js runtime<br/>route splitting, Link prefetch,<br/>image and font preload"]

  subgraph ci["CI and deploy (container): required checks"]
    direction TB
    boundary["Boundary lint, G and L rules<br/>decision 0026 · islands stay in their area"]
    heavy["Heavy-library lint · #2037<br/>library only in X.client.tsx,<br/>X.client.tsx only from X.lazy.tsx"]
    budget["JavaScript budget gate · #926<br/>each public page's client bytes<br/>from the production build"]
  end

  neighbor -->|HTTPS| route
  route --> server
  route -->|"use cases through server.ts"| core
  server --> light
  server --> entry
  entry -->|"next/dynamic"| impl
  impl --> lib
  nextjs -.->|"splits and prefetches routes"| route
  boundary -.-> entry
  heavy -.-> impl
  budget -.->|"measures"| route
```

## How it is enforced

The model is held by checks, each with its own issue, so it can't drift into a sentence nobody
reads:

- **Boundary lint (exists, decision 0026 §2.4).** Islands are `ui/` code, so the G and L rules
  already keep them inside their area and away from the core.
- **Heavy-library lint (#2037).** One shared list of heavy client libraries; importing one outside
  an island's `X.client.tsx`, or importing an island's `X.client.tsx` from anywhere but its own
  `X.lazy.tsx`, fails lint with a message that names the entry to use. Adding a library is one
  line. The rule settles how the passkey loaders' names fit the shape.
- **JavaScript budget gate (#926).** A required check that fails a pull request which grows a
  public page's client JavaScript past its budget. Each budget starts from that page's measured
  size on `main` with a small margin, and is lowered as pages shrink (the owner's decision of
  2026-12-14, recorded on #926).
- **Measured moves (#2038).** With the gate's per-page numbers, the heavy parts each page doesn't
  always render move behind lazy entries, the budget post first, and each page's budget drops to
  its new size so it can't grow back.
- **First-screen fixes (#2036).** The first picture preloads, the old `priority` prop goes, and
  only the first screen's font files are preloaded, with numbers before and after.
- **Authors and reviewers** follow the repo's
  [`vercel-react-best-practices`](../../../.agents/skills/vercel-react-best-practices/SKILL.md)
  rules (`bundle-dynamic-imports`, `bundle-barrel-imports`, `bundle-conditional`,
  `bundle-preload`), which the self-review and the review already load; this record points to
  them rather than repeating them.

## Consequences

- A page pays for a heavy part only when it renders it, and a change that makes a page heavier
  fails before it merges, with the page and the size named.
- Adding an interactive part has a fixed shape: implementation, lazy entry, placeholder. Small
  client components (a button, a form) need none of it.
- **Costs.** A lazily loaded part arrives a moment after the page when it renders in the browser
  only; its placeholder keeps the layout still, and the server render keeps its content readable
  meanwhile. The budgets need upkeep: a page that grows on purpose raises its budget in the same
  pull request, where the reviewer sees it. `optimizePackageImports` is marked experimental in
  Next.js, so an upgrade's release notes are read for it.
- **What this does not promise.** It sets how client code loads. Page speed as a whole (server
  time, pictures, the database) stays with the speed baseline (#923) and the fast-code rule
  (#922), which point here for loading.

## Links

- Issues: #2034 (epic), #2035, #2036, #2037, #2038, #926, #922, #923, #592.
- Decisions: [0026](0026-architecture-model.md) (the model this adds to),
  [0018](0018-charts-behind-our-own-port.md) (charts drawn on the server).
- Next.js 16 docs, as installed (`node_modules/next/dist/docs/`) and online:
  [lazy loading](https://nextjs.org/docs/app/guides/lazy-loading),
  [`optimizePackageImports`](https://nextjs.org/docs/app/api-reference/config/next-config-js/optimizePackageImports),
  [`<Image>` `preload`](https://nextjs.org/docs/app/api-reference/components/image#preload),
  [fonts, `preload`](https://nextjs.org/docs/app/api-reference/components/font#preload),
  [`<Link>` `prefetch`](https://nextjs.org/docs/app/api-reference/components/link#prefetch),
  [package bundling and `next analyze`](https://nextjs.org/docs/app/guides/package-bundling).
- C4 model: [components](https://c4model.com/abstractions/component),
  [diagrams](https://c4model.com/diagrams).
- React: [`lazy`](https://react.dev/reference/react/lazy).
