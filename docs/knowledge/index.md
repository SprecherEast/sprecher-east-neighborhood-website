# Knowledge index

Notes load when the work reads, writes or edits their files ([0019](../architecture/decisions/0019-knowledge-layer.md)). For work that opens no file, run `npm run agent-context -- --for <file>` and read what it lists ([why](../guidelines/writing-rules.md#loading-caveat)).

Any image (photo, backdrop, illustration): start at [images on the site](../guidelines/images.md).

## Notes

- [Events](../../src/modules/events/README.md): calendar, listings, this week, official meetings.
- [Contact forms](../../src/modules/contact/README.md): form checks, held emails, retention.
- [AI agent access](../../src/modules/agents/README.md): MCP access, drafts, runs.
- [Email verification](../../src/modules/verification/README.md): email confirmation links, retention.
- [Directory](../../src/modules/directory/README.md): FAQ, resources, groups, portraits.
- [Theme](../../src/platform/theme/README.md): tokens, light and dark, theme options.
- [Roadmap](../../src/modules/roadmap/README.md): public plan page.
- [Accounts](../../src/modules/accounts/README.md): sign-up, sign-in (password, Google, passkeys), resets, limits.
- [Site navigation](../../src/modules/site/navigation/README.md): header, footer, forum link, redirects.
- [UI kit](../../src/platform/ui/README.md): shared components; raw tags banned outside.
- [Buttons and links](../../src/platform/ui/actions/README.md): buttons, button row, links, skip link, text divider, brand logos, segmented control.
- [Article pages](../../src/platform/ui/article-pages/README.md): post and event page header, meta bar, featured image, breadcrumbs, related links.
- [Badges](../../src/platform/ui/badges/README.md): badge sizes, press behavior, certainty and cancelled marks.
- [Cards and layout](../../src/platform/ui/cards-layout/README.md): cards, sections, text styles, empty state and plain layout parts.
- [Dialogs and menus](../../src/platform/ui/dialogs/README.md): dialog, route dialog, popover menu and header menu.
- [Disclosure](../../src/platform/ui/disclosure/README.md): the open-and-close box, its looks and its scrolling.
- [Form fields](../../src/platform/ui/form-fields/README.md): fields, form, money input, shared control box.
- [Maps, figures and zoom](../../src/platform/ui/maps-figures-zoom/README.md): pictures, captions, credits, enlarge dialog and the map embed.
- [Toast, alerts and progress](../../src/platform/ui/notices/README.md): toast, alert tones, dismissible notice, progress bar, page placeholder.
- [Page behaviors](../../src/platform/ui/page-behaviors/README.md): version check, page-move progress bar, load more, live preview.
- [Photo surfaces](../../src/platform/ui/photo-surfaces/README.md): faded photo backdrops and the two frosted glass looks.
- [Showcase](../../src/platform/ui/showcase/README.md): Storybook, the native showcase and the examples files.
- [Switch](../../src/platform/ui/switch/README.md): the on-or-off switch and its field.
- [Tabs and page menu](../../src/platform/ui/tabs/README.md): tabs with their own links, and the On this page menu.
- [Charts and data displays](../../src/platform/ui/chart/README.md): charts, breakdown, legends.
- [Share bill and strip](../../src/platform/ui/chart/shares/README.md): the bill receipt, share strip and bar track.
- [Activity maps](../../src/platform/ui/chart/activity/README.md): area chart, heat map and period navigation.
- [Site pages](../../src/modules/site/README.md): CMS pages, blocks, layout (header: Site navigation).
- [Payload adapter kit](../../src/platform/payload/README.md): roles, drafts, queue, jobs, link, site-address helpers, keyset paging.
- [Shared kernel](../../src/platform/lib/README.md): dates, money, page numbers, emails, chart rules, bill math.
- [Platform services](../../src/platform/service/README.md): email, robot check, analytics, metadata, runUseCase, background tasks, per-request memo.
- [Preview copy](../../src/platform/payload/previewCopy/README.md): what previews copy.
- [Rich-text adapter](../../src/platform/richtext/README.md): article text, blocks, Markdown tags.
- [Whole tax bill](../../src/platform/richtext/editorial/README.md): tax-bill tab: counting, notes, notices, limits.
- [News](../../src/modules/news/README.md): posts, bylines, search, categories, top issues.
- [App shell](../../src/app/README.md): layout, sitemap, proxy (bounded paging), headers, Payload config.
- [System map](../../developer/app/map/README.md): interactive map of the application and how we work, on the developer site.
- [Payload routes](<../../src/app/(payload)/README.md>): admin, REST, GraphQL, access, API headers.
- [Component gallery](<../../src/app/(frontend)/dev/README.md>): dev-only page.
- [Seed](../../src/endpoints/seed/README.md): demo content, preview accounts.

## Reference (`npm run docs:generate`)

- [Content types](../reference/content-types/README.md): fields, access, hooks.
- [Screens](../reference/routes.md): pages and routes.
- [Endpoints](../reference/endpoints.md), [MCP tools](../reference/mcp-tools.md), [jobs](../reference/jobs.md).
- [Shared components](../reference/components/README.md): props, variants, use.
- [UI element coverage](../reference/ui-coverage.md): component per element.
