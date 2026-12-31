# Project facts: hosting

Part of the [project facts](../project.md), split by topic so a task loads only the part its files need.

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
  preview runs as `sprecher-east-pr-<number>` on its own port, [`ops/previews.md`](../../ops/previews.md));
  Next listens on `127.0.0.1:3000` only (#118), so visitors reach it through Caddy
- **Web server**: Caddy (HTTPS on 443 and HTTP on 80, reverse proxy → `127.0.0.1:3000`); request
  body limit on the form endpoints (#124)
- **Analytics**: Umami (self-hosted, Docker, in `/var/www/umami`: Umami on `127.0.0.1:3100`, its
  Postgres database not published), installed by the deploy at `stats.<domain>` once the GitHub secret
  `UMAMI_ADMIN_PASSWORD` and the DNS record exist; the default admin password is replaced before
  Caddy exposes it (`ops/install-umami.sh`, #948, steps in [`ops/umami/README.md`](../../ops/umami/README.md))
- **Backups**: daily, weekly and pre-deploy archives of the database, media and `.env.local` in
  `/var/backups/sprecher-east` (#148); restore steps in [`ops/README.md`](../../ops/README.md). A weekly restore drill
  brings the newest daily archive back in a scratch copy of the site and checks it (#1984,
  [Restore drill](../../ops/README.md#restore-drill-1984))
- **Off-site backup**: weekly, the newest daily archive sealed to the owner's public key and uploaded to
  Google Drive with rclone, once the public key and the secret `OFFSITE_BACKUP_RCLONE_CONF` exist (#1332;
  how it works, the signal, restore: [`ops/offsite-backup.md`](../../ops/offsite-backup.md))
- **Hostinger API**: Use `$HOSTINGER_API_KEY` env var for snapshots and management
  - API base: `https://developers.hostinger.com`
  - Snapshot endpoint: `POST /api/vps/v1/virtual-machines/1371281/snapshot`
- **SSH**: User `root`, port 22, key at `~/.ssh/id_ed25519_sprecher`; deploys may reach it over Tailscale (#2121)
- **CI/CD**: every merge to `main` runs `.github/workflows/deploy.yml` from CI, once the required
  checks pass: GitHub Actions builds the release with the server's Node version, uploads it to
  `releases/<commit>`, and the VPS backs up, migrates, switches `current`, reloads PM2 and checks
  the site, switching back if it doesn't answer (#245). Rollback by hand: `ops/rollback.sh`.
  Some GitHub runners get no answer from the server, on SSH and the web ports alike, while
  others in the same minute connect: Hostinger's own network filter, which customers can't see,
  likely blocks some of the shared addresses GitHub's runners use (#1825; confirming it: #1993). So
  each deploy job first waits for the server's SSH port, five tries over about five minutes
  (`.github/scripts/wait-for-server.sh`, the `tries` input of the `vps-ssh` action), and names the
  runner's address and whether the web port answered when it gives up. Then `deploy-retry.yml`
  re-runs that job and those after it once, on a fresh runner, even if a job the deploy doesn't wait for
  failed (#2226), but not if one it waits for did, the deploy failed otherwise, someone cancelled a job, or
  `main` moved on. Every `ssh vps` connection, previews included, gives up after 20 seconds and tries three
  times. Preflight also reports the server's own firewall and ban tools, and where each nftables block rule
  sits (`ops/server-network-facts.sh`). The owner chose a private connection for deploys (2026-12-21, #2121):
  once its repository variables are set, Preflight and Deploy join the owner's Tailscale network as short-lived
  `tag:ci` nodes, with GitHub's federated identity and no stored Tailscale credential, and SSH to the server's
  `tag:server` node; with them unset, when the join fails, or when the server's SSH port gives no answer over the
  tailnet, SSH uses the public address as before (a warning says
  so). The nightly preview sweep takes the same route as a `tag:ci-preview` node, with its own preview-only
  identity (#2242); the other preview jobs stay on the public address. Public SSH stays open as the fallback until
  a later step closes it. Setup, the variables and recovery when
  Tailscale is down: [Deploys over Tailscale](../../ops/README.md#deploys-over-tailscale-2121).
  The server scripts are in [`ops/`](../../ops/README.md)
- **Branches**: GitHub deletes a pull request's branch when the pull request merges (the repository
  setting "Automatically delete head branches", #1358). Turn it off by setting `delete_branch_on_merge`
  to false in the repository settings
- **Caddy config**: `/etc/caddy/Caddyfile`. Rules for editing it (never overwrite, back up,
  validate) are in [`guidelines/security-server.md`](../guidelines/security-server.md#infrastructure-security)
- **Developer site** (#1459, #1530): `dev.sprechereast.com` serves the developer pages for the people building the
  site: the developer home page at `/`, the component showcase at `/showcase/` and, until #1541 removes it, the
  Storybook showcase at `/storybook/` (the system map, #1446 and #1463, is at `/map/`). The pages are a second small Next.js
  project in `developer/` that exports plain files (`npm run developer:build`), built from the site's UI kit and
  theme; the site's own app holds no route for them. The files are in `/var/www/sprecher-east-developer`, served by
  the same Caddy through one block (`/etc/caddy/previews/developer.caddy`), open to everyone without sign-in and kept
  out of search engines; no app, database or secret is behind it. The production deploy builds them into each
  release and publishes them after the release is live, and a failure there never fails or rolls back the deploy
  ([`ops/developer-site.md`](../../ops/developer-site.md)). A pull request preview serves the developer pages only when its change touches them: the system map at
  `/developer-preview/map/index.html` (#1463); one
  that changes the Storybook showcase gets its own copy at `/showcase/index.html` ([`ops/developer-site.md`](../../ops/developer-site.md#the-storybook-showcase-in-a-preview-1459))
- **Live domains**: `sprechereast.com` (HTTPS), `www.sprechereast.com` (redirects to it). The
  domain sends HSTS (`max-age` in `ops/caddy/hsts.caddy`, rolled out in stages; no
  `includeSubDomains` or `preload`), and plain HTTP to the IP on port 80 redirects to
  `https://sprechereast.com` with a 308 (`ops/caddy-https.sh`, #235)

## Connected Tools

- **Slack** (MCP): sprechereast.slack.com, channel #sprecher-east-na (ID: C0AJ124LBB2)
- **Analytics**: Umami, self-hosted (see VPS / Hosting); the public site counts visits and, as a separate "likely human, not certain" event, clicks on buttons and outbound links (`src/platform/analytics/`, #950, #975)
