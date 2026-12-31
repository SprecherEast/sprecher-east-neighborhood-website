# Next.js: routes, metadata and caching

Part of the [Next.js and Tailwind patterns](nextjs-tailwind.md), split by topic (#1590); the other rules are in the entry.

## CMS Page Routes

The `src/app/(frontend)/[slug]/page.tsx` pattern:

1. `generateStaticParams()` — lists all pages (`listPageSlugs()` from `@/modules/site/server`), returns `{ slug }` array
2. `Page` component — resolves slug (default `'home'`), fetches page via cached query (`getPageBySlug()`), renders `<PageHero>` (when the page has a hero) + `<RenderBlocks>`
3. `generateMetadata()` — calls `generateMeta({ doc })` from `src/platform/seo/generateMeta.ts`

All page queries use `cache()` from React to deduplicate fetches between Page and generateMetadata.

## Custom Collection Routes

For non-CMS pages like `/posts`, `/events`, `/resources`, `/faq`:

```
export const dynamic = 'force-static'
export const revalidate = 600
```

Fetch data through the owning module's use cases (from its `server.ts`), whose `data/` queries call the Payload Local API (not Route Handlers). Use `select` to limit returned fields and `depth` to control relationship population.

## Metadata and SEO

**IMPORTANT**: The root layout (`src/app/(frontend)/layout.tsx`) has `title.template: '%s — Sprecher East'`. This automatically appends the brand name to every page title.

- **Never append brand name** in `generateMeta()`, page metadata, or seed data `meta.title`
- Set `meta.title` to the page name only: `'Home'`, `'About'`, `'Contact'`
- The layout template handles branding — setting `title: 'About'` produces `'About — Sprecher East'`
- Use `generateMeta()` from `src/platform/seo/generateMeta.ts` for CMS pages. Collection detail pages (`/posts/[slug]`, `/events/[slug]`) must override `openGraph.url` with the correct route prefix — `generateMeta` only produces generic `/${slug}`.
- For custom routes, return `{ title: 'Page Name', description: '...' }` directly
- When writing fallback strings with template literals, always guard against null/undefined: `event?.title ? \`Details for ${event.title}\` : ''`— never`\`Details for ${event?.title}\``which produces`"Details for undefined"`
- The SEO plugin `generateTitle` (`src/platform/payload/seoGenerators.ts`) returns the page name only — never append brand name there either. Fallback should be `'Sprecher East'` (not empty string) so the admin UI pre-fill is useful

## Caching

- Use React `cache()` to deduplicate server-side fetches within a request
- Pages refresh on save through the Content changed port: the CMS hook announces, and the Next.js adapter (`src/app/nextContentChanged.ts`) calls `revalidatePath()` and expires cache tags with `expireCacheTag()` rather than `revalidateTag()` (`docs/project/gotchas-cms.md`, Known Gotchas). A route pattern names its route groups (`/(frontend)/[slug]`)
- Never call Route Handlers from Server Components: fetch through the owning module's use cases
- For site URL, use the shared `getServerSideURL()` from `src/platform/lib/getURL.ts` (see the DRY principle in [`development.md`](development.md#dry--dont-repeat-yourself))
- Static pages use `revalidate = 600` (10 minutes) as default ISR interval
