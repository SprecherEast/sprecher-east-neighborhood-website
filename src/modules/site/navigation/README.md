---
name: 'Site navigation'
type: feature
summary: 'header, footer, forum link, redirects.'
aliases: ['header', 'footer', 'redirects']
relationships: [{ 'type': 'depends-on', 'target': 'src/modules/site/README.md' }]
---

# Site navigation

The header navigation, the footer, the forum link and the redirects editors set: where their links
come from, when they refresh, and how a redirect is followed without showing a draft. Fields, access
and hooks: [header](../../../../docs/reference/content-types/header.md) (build it with `npm run docs:generate`), [footer](../../../../docs/reference/content-types/footer.md),
[redirects](../../../../docs/reference/content-types/redirects.md); kit pieces:
[navigation](../../../../docs/reference/components/navigation.md). Pages and blocks are in the [Site pages](../README.md).

## How the pieces link

- **The navigation store** (#1916): the header and footer are read through Site pages' storage port, `NavigationStore` in `domain/ports.ts`. It gives the header's items (`getHeaderLinks`) and the footer (`getFooter`: its links, and the forum address as stored) as plain `href`, `label` and `external`, in the editor's order. A link with no address or whose target can't be resolved is left out; a header item keeps its usable submenu links, and with none it is a plain link. No Payload word crosses it. The Payload adapter is `data/globals.ts`, reached only through `data/adapter.ts`; an in-memory fake (`testing/inMemoryNavigationStore.ts`) passes the same contract (`testing/navigationStoreContract.ts`, run by `data/navigationStore.test.ts` and `testing/inMemoryNavigationStore.test.ts`).
- A nav item is the shared link field (a page or post, or a custom URL); `resolveLink` turns it into an `href`, and "open in new tab" becomes `external` (`src/platform/payload/link.ts`, `resolveLink.ts`), in the adapter's mappers (`toHeaderNavLinks`, `toFooterContent` in `data/mappers.ts`), the only code that reads the generated types; the screens get plain props (#617).
- Header and footer are read with their linked pages populated whether or not those pages are published (`data/globals.ts`, #251). The contract doesn't promise this; the Payload adapter keeps it until #251 changes it.
- The footer global holds the forum address. The footer and each post page link to it through `toForumUrl`, and both links are hidden unless it is a plain `https://` address with a real host (`domain/forum.ts`; `application/getForumUrl.ts` takes the store; `ui/SiteFooter.tsx`, `ui/ForumPrompt.tsx`).
- A redirect's target is a page, post or event reference or a custom URL; a custom URL wins, and a reference is looked up as a visitor (`application/getRedirectTarget.ts`, `data/documents.ts`).
- Each cache tag is named once (`domain/cacheTags.ts`) and used by both the cached read (`server.ts` for the header and footer, `data/redirects.ts`) and the hook that expires it (`cms/revalidateGlobal.ts`, `cms/revalidateRedirects.ts`).
- `server.ts` binds the store and draws the screens: `SiteHeader` draws `SiteHeaderBar` with the store's links, and `SiteFooter` draws `ui/SiteFooter.tsx` with the footer's content, both plain props. The account links arrive as slots (`accountMenu`, `mobileAccountMenu`) from the layout, which composes the Accounts area (decision 0008).

## Behaviors and events

- **The header and footer are cached until an editor saves them;** saving expires `global_header` or `global_footer`, unless the save sets `disableRevalidate` (the seed). The cache is applied where the store is bound (`server.ts`), under the keys `header-links` and `footer-content`. Nothing refreshes them when a linked page is published or renamed, so a link to an unpublished page already shows and a renamed page keeps its old link until the global is saved (`cms/revalidateGlobal.ts`, `server.ts`, `data/globals.ts`, #251).
- **Saving a redirect expires the `redirects` tag;** deleting one by hand expires nothing (`cms/revalidateRedirects.ts`). A redirect is followed at render time by `PayloadRedirects`: a match sends the visitor on, with none the page answers 404, unless the page exists and says so (`disableNotFound`), which still honours a redirect set over it (`ui/PayloadRedirects.tsx`, mounted by `src/app/(frontend)/[slug]/page.tsx` and `posts/[slug]/page.tsx`).
- **The redirect list and looked-up targets are cached for at most `LOOKUP_CACHE_SECONDS` (10 minutes),** besides their tags: a save expires a tag inside its transaction, before the commit, and Payload has no hook after it, so a visit in that moment can cache the old answer for that long at most. An item that takes an address expires its entry, so an old address never leads back to itself (`data/documents.ts`, `data/redirects.ts`, `domain/cacheTags.ts`).
- **Renaming a published page, post or event keeps its old addresses working:** the Content changed port announces the rename with the slug visitors knew and the item's id, and site's listener saves a redirect from the old address to the item itself (the plugin's reference type), so every earlier address follows the item however often it is renamed. A rename is compared with the item as last published, so renaming in Admin (autosaved drafts, then Publish) counts. **An address belongs to the item published at it:** on a first publish or a rename, every redirect from that address to an item (this one or another) is removed, so a new item at a freed slug is shown there and two items that swap slugs can't loop; a custom redirect an admin set stays, at the address an item takes and at the one it leaves (a rename adds nothing over it). A slug longer than `SLUG_MAX_LENGTH`, or one that isn’t one safe part of an address is refused, by the listener and when a redirect is followed, so no rename leads off the site. The rule is `domain/rememberOldAddress.ts`; the listener in `cms/rememberOldAddresses.ts` runs it in the save's own request over the Payload adapter kit's `redirectRecords`, joined to the Next.js adapter in `src/payload.config.ts`; the hooks only announce (#838).
- **The redirects plugin covers the collections in `REDIRECT_TARGETS` (pages, posts and events),** written once in the Payload adapter kit, from which the target look-up and the listener take their types; only admins read or change redirects in Admin, while the site reads them regardless and a rename writes them through `redirectRecords` (`cms/redirectsOptions.ts`, `src/platform/payload/redirectRecords.ts`, `data/redirects.ts`). Redirects in `redirects.js` run before any page renders and are an empty list today (`src/redirects.test.ts`).
- **The mobile menu closes** when the page changes, when a link or button inside it is used, and when the screen grows past the desktop breakpoint, so the scroll lock cannot stay (`ui/SiteHeaderBar.client.tsx`).
- **The logo link is one shared component** used by the header, the mobile menu and the footer, as tall as a tap needs (`ui/Logo.tsx`, #741); it links through the kit's `AppLink`, so it shows the page-move progress bar like every other link (#1966).
- **The footer's closing line is fixed text,** not an editor field, and never calls the site an association or an initiative (`ui/SiteFooter.tsx`, #1010).

## Shared pieces it uses

- `link` and `resolveLink` (`src/platform/payload/`), `expireCacheTag`, `documentHref` (`src/platform/lib/`; the home page is `/`), `isAdminOrEditor` and `isAdmin`.
- Kit: `Link`, `Button`, `Dialog`, `Text`, `MetaList`, `layoutSizes` (`src/platform/ui/`).
- Related notes: [Site pages](../README.md) (the pages and posts the links point to; a renamed page keeps its old link until the global is saved), [Accounts](../../accounts/README.md) (the account slots), [Payload adapter kit](../../../platform/payload/README.md) (`link`, `resolveLink`), [Shared kernel](../../../platform/lib/README.md) (`documentHref`), [UI kit](../../../platform/ui/README.md).
- Where it meets other business areas (decision 0008): the layout supplies the account slots; pages in `src/app/` mount `PayloadRedirects` and `ForumPrompt`; `src/payload.config.ts` sets up the plugin and globals.

## Rules and the tests that protect them

- **Who may edit:** header and footer are readable by anyone and editable by staff only; saving expires only their own tag (`cms/navGlobal.ts`; `cms/navGlobal.test.ts`, `cms/linkGroup.test.ts`).
- **The header leaves out Contact and ends with Search:** an item pointing to `/contact` is dropped by the header bar, which has its own Contact button: a screen rule, so the store gives every resolvable link (`ui/headerButtons.ts`, `ui/SiteHeaderBar.client.tsx`; `ui/headerButtons.test.ts`, `ui/SiteHeaderBar.client.test.tsx`, `ui/HeaderNav.client.test.tsx`). The footer keeps every resolvable item and adds the forum link last (`ui/SiteFooter.tsx`; `ui/SiteFooter.test.tsx`).
- **A link is current on its own page and inside its section,** never on a page that only starts with the same letters; outside links are never current (`domain/nav.ts`; `domain/nav.test.ts`).
- **Submenus open by a press, never by hover:** an item with up to eight usable `subItems` is a button (a panel on a wide screen, an accordion on a phone) and its own link is not followed; with none it stays a link; the footer has none. Header and footer each hold at most six items, and only the header's items take submenu links, up to eight (`maxRows` in `cms/navGlobal.ts`; `ui/HeaderNav.client.tsx`, `NavMenu` in the kit, #1237; `ui/HeaderNav.client.test.tsx`, `ui/SiteHeaderBar.client.test.tsx`).
- **The forum link is shown only for a safe address:** https with a real host and no login in it, else no link on the footer or the post page (`domain/forum.ts`, `application/getForumUrl.ts`; `domain/forum.test.ts`, `ui/ForumPrompt.test.tsx`).
- **Linked pages are populated whether or not published** (`data/globals.ts`; `data/globals.test.ts`), and each global is cached under its own tag (`server.ts`; `testing/composition.test.ts`).
- **Both stores keep the navigation contract:** order, links that go nowhere left out, page addresses (the home page at `/`), submenus, the forum address as stored, empty lists (`testing/navigationStoreContract.ts`; `data/navigationStore.test.ts`, `testing/inMemoryNavigationStore.test.ts`).
- **A redirect never reveals a draft or leaves the site for a slug:** a target that is a draft, deleted, unreadable or has an unsafe slug answers `null`; a custom URL wins over a reference (`application/getRedirectTarget.ts`; `application/getRedirectTarget.test.ts`, `ui/PayloadRedirects.test.tsx`, `cms/revalidateRedirects.test.ts`).
- Footer headings, tap sizes and the logo link: `ui/SiteFooter.test.tsx`, `ui/Logo.test.tsx`; the code redirects list stays a list `next.config.js` can call: `src/redirects.test.ts`.

## Boundaries

- Entry files, in `src/modules/site/` (the code of this part sits in that business area's folders): `server.ts` (header, footer, forum, redirects; it binds the navigation store and caches it), `cms.ts` (globals, hooks), `index.ts` (the forum default, `FORUM_DEFAULT_URL`, and the sitemap tag). `ui/SiteHeaderBar.client.tsx` and `ui/HeaderNav.client.tsx` are client code and, like `ui/SiteFooter.tsx`, get plain props only: no screen reads `data/` or the Payload adapter kit.
- It imports no other business area; lint enforces the layer and area rules (`eslint.boundaries.config.mjs`).

## Decisions

[0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md). Forum: #485. Nav caching: #251.

## Known gaps

- Deleting a redirect by hand does not expire the cached list (`cms/revalidateRedirects.ts` runs on save only), so it can still be followed for up to `LOOKUP_CACHE_SECONDS`; the listener expires it when it removes one.
