# Project facts: gotchas in Payload and the CMS

Part of the [project facts](../project.md), split by topic so a task loads only the part its files need.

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
- **`server-only`**: Server code outside the CMS config that queries Payload or reads cookies (utilities, `data/`, `server.ts`) starts with `import 'server-only'`, so a client component importing it fails the build. Use cases are kept out of the browser by lint instead (client code may not import `application/`); the guard still in them is counted as a quick-fix violation of L3 (#1766). Collections, hooks and plugins never import it: the Payload CLI (`migrate`, seed) loads them outside Next.js, where it throws. Hooks use the `req.payload` they are given
- **Cache tags**: Expire them with `expireCacheTag()` from `src/platform/payload/expireCacheTag.ts`. Since Next 16, `revalidateTag` needs a second argument; the helper passes `{ expire: 0 }`, so the next visitor gets fresh content
- **Agents and MCP** (#336): agents use `/api/mcp` (Payload's MCP plugin) with an API key an admin creates in Admin (Agents → API Keys) for an `agent` account; the key is shown once and never goes in the repo or an issue. Runs are under Agents → Agent Runs. The plugin imports `typescript` at runtime, so `typescript` is a production dependency (the release prunes dev ones), and `package.json` overrides its `@modelcontextprotocol/sdk` and `zod` to patched versions; drop those overrides once the plugin ships them
- **Live Preview**: posts and events (#363) open their real page from the draft in Admin's Live Preview, refreshed on autosave by `LivePreviewListener` (`RefreshRouteOnSave`). A card preview is never shown inside a post or event page's layout (#532)
- **Draft Preview**: Requires `PREVIEW_SECRET` env var for signed preview URLs
