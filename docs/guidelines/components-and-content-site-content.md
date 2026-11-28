# Content: navigation links, quality and seed data

Part of the [reusable components and content quality guideline](components-and-content.md), split by topic (#1590); the other rules are in the entry.

## Nav Links

When creating navigation links (header, footer, CTAs):

- Prefer `type: 'reference'` with `reference: { relationTo: 'pages', value: pageId }` for internal CMS pages
- Use `type: 'custom'` with `url: '/path'` only for non-CMS routes (e.g., `/events`, `/posts`, `/faq`)
- Reference links auto-update if the page slug changes; custom URLs break silently

## Content Quality

- Brand name is always "Sprecher East" — never "SENA", "SE", or abbreviations
- Always be transparent about AI assistance — this is an unofficial, AI-assisted initiative
- No real PII in source code or seed data — use `@example.com` for emails, placeholder names for board positions
- Content tone: friendly, direct, community-focused. Not corporate, not bureaucratic.

## Seed Data Rules

- **No weak passwords**: Use `process.env.SEED_PASSWORD || crypto.randomUUID()` for seed user passwords
- **No real email addresses**: All seed emails use `@example.com` domain
- **Set `_status: 'published'`**: Required for all draft-enabled collections in seed data
- **Use `context: { disableRevalidate: true }`**: Prevents revalidation errors during seeding
- **Meta titles are page names only**: e.g., `'Home'`, `'About'`, `'Contact'` — never include brand name (layout template adds it)
