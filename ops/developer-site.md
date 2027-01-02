# Developer site (#1459, #1530)

Back to the [server scripts](README.md).

`https://dev.sprechereast.com` serves the developer pages, for the people building the site: the developer home
page at `/`, the component showcase at `/showcase/` (a few main components with settings to
try, and a page for each group under it, #2268, #2276) and the system map at `/map/` (#1463), and, until #1541 removes it, the Storybook showcase at `/storybook/`. The pages are plain files
served by the same Caddy as the live site: no second app, no host check in the app, no sign-in (the repository is
public, so a page shows nothing that is not), and kept out of search engines. The owner decided this on 2026-11-24
(recorded on #1424, #1446 and #1459); the findings and the options weighed are on #1459, and #1530 chose how the
pages are made (below).

**How the pages are made (#1530).** They are a second, small Next.js project in `developer/`, built with Next.js's
own static export (`output: 'export'`) from the repository's UI kit, theme and fonts (`npm run developer:build`,
output in `developer/out/`; `npm run developer:dev` runs it locally on port 3200). It is not part of the site's own
app: `src/app/` holds no route for these pages, so there is nothing on `sprechereast.com` or on a pull request
preview to answer, hide or forget to hide, and the site's build never compiles them. The options weighed on #1530:
Caddy proxying the name to the app (rejected: the name would reach the production app, APIs, admin and database,
less isolated than #1459 decided) and copying prerendered pages out of the site's own build (rejected: it relies
on Next.js's internal output layout, and the pages' paths would clash with the home page). The pages cannot call
Payload (there is no database at export time) and a page that needs data reads files in the repository.

**What the pages may import (#2156).** The site never imports `developer/`. The other way, lint checks what
`developer/` (tests included) imports from the site (`eslint.boundaries.config.mjs`). The pages may use
`src/platform/` and a business area's `index.ts` and `server.ts`. Lint refuses an area's other files (its
`actions.ts` and `cms.ts` included), the app shell (`src/app/`), the seed and the files at the top of `src/`, by
alias or relative path, in an `import`, `export from`, `import()` or `require()` (`developer/lint.test.ts` checks).
Packages are not restricted by this rule.

```text
/var/www/sprecher-east-developer/       root-owned, a sibling of production's and the previews' folders
  releases/<release>/                   the export (index.html, 404.html, showcase/, _next/, ...) and storybook/
                                        (nothing else), one per publish
  current -> releases/<release>         what Caddy serves
/etc/caddy/previews/developer.caddy     the site block (ops/caddy/developer-site.caddy), imported by the
                                        previews' import line; not `pr-*.caddy`, so the preview scripts never see it
```

**What the production deploy does, in order** (`developer-site.sh`, from the release's own `ops/`, after the
release is live and `caddy-previews.sh` has run). A step that fails stops the next ones and leaves the previous
developer site, files and block, as it was:

1. **In the build job** (no secret): `build-developer-pages.sh` runs `npm run developer:build` into the release's
   `developer-site/pages` (about 50 s, 1 MB), and `build-showcase.sh` runs `npm run storybook:build` into
   `developer-site/storybook` (about 40 s, 9 MB more upload, 15 MB more per kept release on the server). Both share
   `optional-build-lib.sh`: if either fails or takes too long (3 minutes for the pages, `DEVELOPER_PAGES_SECONDS`; 10 for Storybook), the release is built without it, with a
   warning, and the build never fails for it. Both build before the site's build, while the dev dependencies are
   installed. The font is the site's own: the files in `src/platform/theme/fonts/` that the theme's `fonts.ts`
   loads for the site, which Next.js copies into the pages' `_next/static/media/` and `.storybook/fonts.css` into
   the showcase.
2. **Preconditions**, each a warning and no change: Caddy and its Caddyfile are there, the developer folder is
   neither inside nor above production's, a preview's or Caddy's (its config folder and its storage folder, with the certificate keys; compared after `realpath -m`; the block file is
   always `developer.caddy` in the previews' folder, never taken from the environment), the Caddyfile imports the
   previews' folder, the headers file is this release's copy, this release is still the live one, the release has
   built developer pages, the pages and the Storybook showcase (if there is one) really are inside its folder (not
   a link out of it), nothing else is changing Caddy (the shared lock, waited for at most `DEVELOPER_LOCK_WAIT`,
   30 s: a skip costs nothing, and the script must not hold up the deploy), the current Caddyfile validates, and
   production's home page answers through Caddy.
3. **Assemble and check.** The release's pages and its Storybook showcase are judged first, as they are
   (`developer-site-check.sh --source`: no link, no file with another name elsewhere, no pipe), because a copy turns
   a link into the file it points to. Then they are copied into a staging folder (the pages at the top, the
   showcase in `storybook/`; a page called `storybook` is refused), which `developer-site-check.sh` judges again:
   only the names Next.js exports (`index.html`, `404.html`, `index.txt`, `__next.*.txt`, `_next/`, `_not-found/`,
   `404/`, `showcase/`, `map/`) and `storybook/`, and a new top-level page is added to that list in the script on purpose;
   no link, no file with another name elsewhere, no hidden name, no file named like a database (with its `-wal` and
   `-shm`), key, dump, archive, backup, log or environment file, in any letter case, nothing writable by anyone, at
   most `DEVELOPER_MAX_BYTES` (100 MiB), no mention of Google's font hosts in any file, in any letter case, and each
   of the site's font files (every file in `src/platform/theme/fonts/`, which the release holds) in the pages as
   `_next/static/media/<face with underscores>-<suffix>.woff2` and in the Storybook showcase as `<face>-<hash>.woff2`:
   Storybook's own Nunito Sans files are in every build and do not count. Then it is renamed into
   `releases/<release>`. The Storybook showcase is optional (a release built without it publishes the pages alone);
   the pages are not (without them nothing is changed and the previous developer site stays).
4. **The block.** Made from the template, checked by Caddy alone, then `caddy_place_block` (`caddy-block-lib.sh`,
   the function `preview-caddy.sh` uses too) makes a whole, compared copy of the previous block, moves the new
   one in with one rename, has Caddy check the whole config, reloads, and waits for production's home page. It runs
   inside an `if`, where `set -e` is off, so each step is checked by hand: a copy that did not finish or a rename
   that failed changes nothing and is never "restored"; a rejected config, a reload that fails or a site that
   stops answering puts the previous block back and reloads again. A copy that cannot be put back stays in the
   folder under a name the import does not match, and the warning names it.
5. **Switch.** `current` is pointed at the new release with one atomic rename.
6. **Live check**, through Caddy on the server: `/`, `/showcase/`, `/map/` and, when there is one, `/storybook/index.html` answer 200; the page sends
   `X-Robots-Tag: noindex` and no `Strict-Transport-Security`; `/robots.txt` says `Disallow: /`; `/api/version`,
   `/admin` and `/.env.local` answer 404 (the app is not behind this name). It waits up to 120 s the first time
   (Caddy orders the certificate when the block first loads) and 20 s after. If it fails and there was an earlier
   developer site, `current` goes back to it, and the block this release replaced with it; with none to go back to, the new files stay and the warning says
   the certificate may still be on its way.
7. The newest 2 releases are kept (`prune_releases`, `releases-lib.sh`, which the production deploy uses too).

Whatever happens in these steps, `deploy-release.sh` ignores the script's exit status and prints a warning, so the
production deploy stays green, and the script runs after production's switch and health check, so it cannot roll
production back. Run it by hand on a release that is live: `bash releases/<release>/ops/developer-site.sh`.

**What it can't reach.** Caddy serves one folder of static files with `file_server` and no proxy, so there is no
app behind the name, and the pages' export holds nothing but what the `developer/` project rendered at build time
(the checks above judge the folder, not how it was made). The folder is judged by what is in it, never by how it was made; links are refused because
Caddy's user can read what the web server's user can (certificate keys among it), so one planted link would
publish it. The block never imports the HSTS file or the form limits (a test fails if it does) and the template has
one root, the developer folder. No secret is added anywhere.

**Headers.** The block imports `/etc/caddy/sprecher-east-preview-headers.caddy`, the pull request previews' own
snippet, so there is one copy: `X-Robots-Tag: noindex, nofollow` on every answer, including the 404 page, and a
`/robots.txt` that disallows everything. No HSTS: production's rule has no `includeSubDomains`, so it does not
bind this name, and a test fails if that changes ([`previews.md`](previews.md)). The 404 page is a `rewrite * /404.html`
inside `handle_errors`, which every Caddy version reads the same (a single argument needs 2.8 or later).

**Browser copies.** Every page and file says `Cache-Control: no-cache`: a browser keeps its copy but asks whether it
is still the newest. Between deploys Caddy answers 304 with no body; a deploy copies every file again, so each is sent
once more after it. With no such header a browser guesses, and can show an old page after a deploy. The 404 page says
`no-store`, because Caddy answers a recheck of a saved 404 page with an empty body, which shows as a blank page.

**The site's CSS.** The built pages and showcase sit in the release (`developer-site/`, or `public/showcase/` in a
preview), and Tailwind scans every file under the project that git does not ignore: those folders and `developer/out/`
are ignored by git, so built files never reach the site's CSS (a test scans a tree with the repository's `.gitignore`
and fails if either build folder is read). The pages' own source is read: a class used only in `developer/` is added to
the site's CSS, a few bytes at most, which is accepted so that the pages share the site's one stylesheet
(`developer/app/globals.css` imports it). ESLint ignores the build folders too (`developer/out/**` and `developer/.next/**` are named in its config, since its root-only `out/**` and `.next/**` do not reach them; `developer/lint.test.ts` checks); the other tools read `src`,
`developer`, `ops`, `scripts` or git's file list.

**Certificate.** One new name, `dev.sprechereast.com`, one order when the block first loads; renewals don't count
against the weekly limit ([`previews.md`](previews.md), the certificate budget bullet). The DNS record is
an A record `dev`, added on 2026-11-24 (#1459).

**Undo.** Remove the block, then the folder: `rm /etc/caddy/previews/developer.caddy && caddy validate --config
/etc/caddy/Caddyfile && systemctl reload caddy`, then `rm -rf /var/www/sprecher-east-developer`. Reverting the pull
request stops the updates but leaves both (and the folder keeps the last published pages). Deleting the `dev` A record ends the name; nothing else depends on it.

**Pull request previews do not serve the developer pages** (#1530): the site's build holds no route for them, and
`build-release.sh` builds them only when the production deploy names a folder (`DEVELOPER_PAGES_DEST`). How the
owner reviews a whole developer page before it merges is decided with the showcase pages (#1533).

**Check on the server after the first deploy** (not provable before: the tests use stand-ins for Caddy): the
deploy's `Server` annotations say `Developer site published`; `curl -sI https://dev.sprechereast.com/` shows 200,
the noindex header and no HSTS from outside; `/robots.txt`; a wrong path answers 404 with the 404 page and the
noindex header; `/` and `/showcase/` show the developer pages, styled, with the site's font, on a phone and a
desktop, in light and dark; `/storybook/index.html` works (stories load, theme, mode and width switches); and the
browser's network tab shows no request to a font host outside the site. The site's own CSS file
(`/_next/static/chunks/*.css`) is the size it was before this deploy, within a few bytes (the built folders must not
have grown it; it was about 147 KB). Plain HTTP to `http://dev.sprechereast.com/` goes to the same name over HTTPS,
not to `sprechereast.com` (production's `:80` block catches other names). Record the results on #1459.

## The Storybook showcase in a preview (#1459)

A pull request that changes a story, a shared component or what it imports (`src/platform/ui/`, `src/platform/richtext/`, `src/platform/lib/`), the theme
(`src/platform/theme/`, `src/themes/`, `globals.css`) or the showcase's settings, build script or packages
(`.storybook/`, `ops/build-showcase.sh`, `postcss.config.*`, `package.json`, `package-lock.json`; the one list is
`.github/scripts/showcase-paths.sh`, notes and tests excluded) gets the component showcase built into its preview:
`plan-preview.sh` writes `showcase=true` for it, and the build job gives `ops/build-release.sh` the folder
`public/showcase`, so `ops/build-showcase.sh` builds it into the release before the site's build (only what is in
`public/` at build time is served). The comment then adds `<preview address>/showcase/index.html`.

- **Served by the preview's own app**, not by Caddy: the preview's Caddy block only proxies to the app, on purpose.
  Caddy runs as a user that can read what the preview account cannot (its certificate keys), and a pull request's
  code could plant a link to one in a folder Caddy serves. A static file the app serves is no more than the pull
  request's code can already do. So no Caddy block, wrapper, sudo rule or server script changes, and no new
  certificate name: the showcase is a path under the preview's own address.
- **Out of the site's CSS:** `public/showcase/` is in `.gitignore`, which Tailwind's source detection follows, so
  the preview's CSS does not carry the showcase's classes (see above).
- **Same headers** as every answer of the preview (noindex, no HSTS), and **removed with it**: the files are in the
  release folder, which teardown deletes.
- **Required for a preview that asks for it:** a showcase that does not build fails the preview's build, and the
  comment says the build failed. (The production deploy's build treats it as optional.)
- **What it adds** to such a preview: about 40 s of build time, 9 MB more upload, and 15 MB of disk in each of its
  two kept releases. A preview without those changes builds exactly as before.

## The developer pages in a preview (#1463)

A pull request that changes `developer/`, the scanner (`scripts/knowledge-map/`) or `ops/build-developer-pages.sh`, and
carries the `preview` label, gets the developer pages built into the preview's `public/developer-preview` folder (the
gate's `developer` output, `plan-preview.sh`). The build sets `DEVELOPER_BASE_PATH=/developer-preview`, so the pages'
links and assets start with that folder (`developer/next.config.mjs`), and the preview comment links the system map at
`/developer-preview/map/index.html`. It is the preview app's own static files: no second server, no extra certificate.
The published developer site sets no base path.

The release is made from `git archive`, so it has no `.git`. The map's scan lists files with git, so `ops/build-release.sh` writes `.release-files` (the committed files of the commit being built) into the release before the developer pages are built and removes it after; the scanner reads that list when there is no `.git` (`scripts/knowledge-structure/cli.mjs`, #1463). The production deploy and a preview build take the same path.
