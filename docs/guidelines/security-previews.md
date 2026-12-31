# Security: pull request previews

Part of the [security guidelines](security.md), split by topic so a task loads only the part its files need. The rules every change meets (packages, input, personal data, secrets) are in [`security.md`](security.md). The rules here bind the same way: they are what to follow during development.

## Pull request previews

A pull request preview (#1070) runs code nobody has reviewed yet, beside production. It starts with
no real secret or service key of its own, and it deploys and runs under one restricted account, not
production's ([`ops/previews.md`](../../ops/previews.md)). Previews are kept off production by the
account's reach, not by trust in the code: what that account can and can't touch is below, and the
isolation check proves it before and after every preview deploy. What holds now:

- **Its own secrets, no real keys** (#1344): `ops/preview-settings.sh` writes each preview's
  `.env.local` (mode 600) with `PAYLOAD_SECRET` and `PREVIEW_SECRET` made at random on the server,
  Cloudflare's published Turnstile test keys, no `SMTP_HOST` (email is logged, never sent), and no
  analytics ID, GitHub token or outside sign-in key. Production's settings are never read or copied,
  and a production sign-in token is worth nothing on a preview. A preview's sign-in cookie sets no
  `Domain`, so production's is never sent to it. The owner decided this (2026-11-11, recorded on
  #1074).
- **Never printed:** the deploy log is public, so no generated secret or test account password appears in it.
- **No basic auth on previews:** they hold only code already public in this repository and content
  already published, and a password would block opening the link on a phone and AI agents taking
  screenshots. Noindex headers and a disallow-all `robots.txt` are required instead
  ([`ops/previews.md`](../../ops/previews.md)).

- **One restricted account** (#1345): the previews' folders, PM2 state and apps belong to one Unix
  account with no password and no other group, whose home, `.ssh` and `authorized_keys` are root-owned,
  so a preview can't add a key or replace the forced command. Its key line is `restrict` plus a forced
  command: a root-owned wrapper, installed from `main` by the production deploy only
  (`ops/install-preview-access.sh`; a preview deploy never writes it), that runs only `facts`, `list`,
  `upload`, `deploy` and `teardown`. Every request word is checked against a fixed pattern (a number of up
  to six digits, a 40-digit lowercase hex commit) before it reaches a path or a command, nothing is
  passed to a shell, and a refusal never repeats the request, because the deploy log is public. An
  uploaded release may hold no path or link that leaves it. The deploy runs `main`'s copy of the deploy
  scripts on the release, never the release's own.
- **Caddy is changed only by a root script the account reaches through one sudo rule** (#1345):
  `ops/preview-caddy.sh` takes one pull request number (the rule matches 1 to 6 digits, and the script
  checks again, and refuses an environment that tries to redirect it), builds the block from `main`'s
  copies of the two templates, has Caddy validate it before it enters the previews folder, moves it in
  atomically, validates the whole config, reloads, and puts the previous block back on any failure. It
  never reads a file from a preview, runs with a fixed PATH (and the rule sets `secure_path`), takes the
  lock every Caddy-changing script shares, and refuses a new block beyond a fixed number of previews
  (each block orders a certificate from a budget production shares).
- **The installer changes nothing on doubt** (#1345): a different account of that name, a link or foreign
  owner on a path it uses, a file it did not write, an sshd that would not take the key line, or a tool the
  account can't run stops it with a warning. It backs up every file it replaces, checks as the account that
  the wrapper works, refuses anything else and that the account can't write its home, runs the host guards
  and the isolation check (#1346), and writes the key line last, only when both pass. The key's public half is committed (`ops/preview-deploy-key.pub`); its private half is the only
  secret of the GitHub environment `preview`, and no preview or teardown job names `production`. The owner
  decided the account, the wrapper and the environment (2026-11-11, recorded on #1074); one account instead
  of a separate runtime user is recorded on #1345 (2026-11-20).

- **A preview can't read production** (#1346): `ops/preview-host-guards.sh`, run as root by the
  production deploy, takes "others" access off production's folder, the backups, Umami's folder and PM2's log folder (the
  production deploy writes with `umask` 022, so what it writes is readable by every account, and a closed
  folder is what keeps it out). It closes a folder only after checking that it is a real root-owned folder
  with only root-owned entries, that Caddy's live configuration and the files in the Caddyfile's folder and the
  previews' folder (backups included) name no path in it, and that no process that isn't root's has it open;
  otherwise it changes nothing and warns. Then Caddy is the proof: `caddy adapt` as Caddy's service user, from `/`
  with the unit's environment (plain `KEY=value` entries only; anything else is a doubt), must give what root's gives, before and after the change (and `caddy validate`
  must pass), so an import, glob or link into a closed folder shows as a difference; a glob over a folder
  Caddy can't open matches nothing without an error, which is why output is compared. If it differs after,
  every mode is put back; if Caddy's user can't be found or is root, or Caddy's lock is held, nothing is
  closed. What is assumed, not proven: what Caddy opens only while it serves, that no other non-root service
  opens a file there by name now and then, and that real Caddy behaves as the tests' stand-ins (verified on
  the first production deploy). It says the old mode; a closed
  folder can't be entered by the account. A later named deploy account for production
  (#1306) needs group access to them.
- **A preview can't reach Caddy's admin endpoint** (#1346): the endpoint on `localhost:2019` accepts any local
  process and replaces the whole config, so an owner-match firewall rule (`iptables` and `ip6tables`,
  `OUTPUT`, the account's user id, that port, `REJECT`) refuses the account's connections, and a systemd unit
  puts it back at boot. The rule is made only when root can reach the endpoint at that port. The other choice,
  a unix socket for the endpoint, was not taken: it changes what `caddy reload` and every script that talks to
  Caddy find, which can't be proven safe here or checked on the server before it could take the site down (the
  decision is on #1346). Caddy's own storage (certificates and keys) is unreadable to the account too.
- **A preview can't schedule jobs that outlive it** (#1346): the account is in `/etc/cron.deny` and
  `/etc/at.deny`. A process a preview starts and detaches still survives `teardown`, which stops only PM2's
  process; that is not covered.
- **The isolation check** (`ops/preview-isolation-check.sh`, #1346) runs as the account before a preview's deploy
  starts (a failure starts nothing and takes down a preview already running under that number) and after it, and again in the installer before a key line is written. It fails when the account can open
  production's settings, database, media, backups, Umami files, PM2 logs, Caddy's storage or the content copy's
  snapshot folder, change in place a picture its preview shares with production, or connect to the admin endpoint. A failing check takes the preview down and fails the deploy, and no key line is written
  (an earlier one is removed) until the guards and the check pass. It prints which place was reachable and
  never a file's content.
- **Production's published content reaches a preview only through a root script, and never as a snapshot**
  (#1397; the owner's decisions of 2026-11-11 are recorded on #1077): the account may run `ops/preview-copy.sh`
  through a second narrow sudo rule (a number of 1 to 6 digits, the same fixed PATH, `secure_path`, privileged mode,
  refused environment and shared lock as the Caddy script). Under the lock it makes a snapshot of production's database
  with `ops/backup-db.mjs` in a folder only root can enter (`PREVIEW_COPY_TMP`, mode 700, made by the installer, which
  changes nothing if it exists with another mode or owner), runs the export from production's current release with a
  minimal environment (a throwaway secret, no `SMTP_HOST`) and from a folder with no settings file, so none of
  production's settings or secrets reaches it, within a time limit (`PREVIEW_COPY_SECONDS`), and deletes the snapshot at
  once and again by a trap on every exit; a killed run's folder is removed by the next run and by the installer. The preview gets only the export's file, which the wrapper writes
  as the account from the script's standard output (root writes no path the account could swap), and hard links to the
  media files the export lists. The staging folder is opened once and judged by what the open file is (real path, type,
  owner), made root's while it is filled, and every link is made inside that open folder, so a link or a swapped folder
  is refused, never followed. A link is made only for a regular, root-owned file that others can read and none can
  write, so the preview can read it and not change it in place, and deleting it removes only the preview's name (Payload
  deletes a file before it writes a new one, so a replacement never touches production's inode); anything else is
  copied. The import is the pull request's own code, which reads only the file, writes no mail, account, session, API
  key or submission, and runs on a database rebuilt every deploy. The root step prints numbers and fixed texts only, and
  neither the snapshot, the file nor a password ever reaches the public log. The isolation check proves the account
  can't enter the snapshot folder and can't change in place a picture it shares with production.
- **An upload is limited by what it unpacks to** (#1346), not only by its size: the wrapper adds up the sizes
  in the archive's listing before it unpacks anything, and refuses more than 3 GiB or a listing it can't
  measure.
- **A production sign-in cookie signs no one in on a preview** (#1344, #1346): the cookie sets no `Domain`, so
  the browser never sends it to a preview address, and a preview's `PAYLOAD_SECRET` differs from
  production's, so a token copied across is refused (`src/modules/accounts/` tests and
  `ops/preview-settings.test.mjs`).
- **The workflow keeps the key away from unreviewed code** (#1075): `.github/workflows/preview.yml` runs on
  `pull_request`, never `pull_request_target`, and builds only a pull request that carries the `preview`
  label (the owner's decision, 2026-11-20, recorded on #1070 and #1075; each preview orders a certificate from a
  weekly budget production shares). A fork or Dependabot run gets no secrets and a read-only token, so it
  gets no preview. The build job runs the pull request's install scripts with no environment and no secret.
  Every job that holds the preview key (the GitHub environment `preview`, which holds only that key and its
  connection values: server facts, deploy, removal when a pull request closes (#1076), the nightly sweep and the
  sign-in hand-out) checks out the default branch's scripts, never the pull request's or its base's (a stacked pull request's base is
  another unreviewed branch), and the server facts, the removal and the sweep set up `ssh` through one shared gate
  (`.github/actions/preview-ssh`) that refuses to start unless all four connection values, the pinned host key
  included, are present (the deploy runs only after the facts passed). The deploy lists the build's archive, sends it to the server on stdin and never unpacks or runs it, and no job names `production` or calls a privileged workflow, because the
  wrapper's deploy prints values from the release into the public log. A same-repository pull request's
  workflow file is its own copy, so a dishonest change could read the key: the server is the boundary, since
  the key can run only the wrapper's six actions. The same holds for the sweep's Tailscale identity (#2242): any
  job that runs in `preview` can ask for it, so the gate fixes its node's tag to `tag:ci-preview`, never the
  deploy's `tag:ci`, and the tailnet's access rules give that tag the server's SSH port only. A grant made for the
  deploy must name `tag:ci`, never `tag:ci-preview`, or every preview job gets it too. The deploy goes through the wrapper only, checks the
  archive's size and what it unpacks to before upload, reports "taken down" when the isolation check took a
  preview down, and when the host guards withhold the key (no key line written) reports previews unavailable
  once and never retries. The one comment holds fixed texts, a link and a short commit, never a log line or a
  secret (`.github/scripts/preview-workflow.test.mjs` and `preview-comment.test.mjs`).
- **A preview has a throwaway test account per role** (#1075, #1393; the owner's decision of 2026-11-20 is
  recorded on #1077): the first account on an empty `users` collection becomes an admin (#354), so a preview is
  seeded (`e2e/previewSeed.ts`, before it is switched on) with one verified `example.com` account for each role
  that signs in with a password (`admin`, `editor`, `resident`, `guest`; `agent` has no password sign-in and a
  preview never gets an API key), and no verification email. The passwords are random, made on the server by
  `main`'s `ops/preview-accounts.sh` (never by the pull request's code, which only reads them), on every deploy,
  into one file in the preview's own folder (mode 600, outside `data/` and the release). They are never printed,
  logged, put in an argument, an environment variable or a comment, and no production account or password is
  ever copied. A redeploy makes new ones for these four accounts and ends their sessions, and rebuilds the
  preview's database, so anything else made in it is gone (#1397). The code a preview runs is unreviewed, and one
  Unix account runs every preview (#1345), so it can read the passwords file of every running preview, not
  only its own. That opens only previews' throwaway accounts, whose databases and settings (`.env.local`) that
  code can already reach. Production's accounts and settings are never touched.
- **A preview's sign-in is handed out sealed, never in the clear** (#1394): the wrapper's `credentials` action
  prints the passwords file only after the seed confirmed it (`.preview-accounts.applied`), and the
  `preview-sign-in` workflow (dispatch only, never `pull_request`, not required) seals it to the requester's
  one-time public key with `openssl` (RSA-OAEP, SHA-256) and prints only the ciphertext, after masking the
  plaintext. A password is never pasted into a chat, an issue, a pull request, a log or an artifact. A dispatch
  runs the workflow file of the branch it is given, so write access can print the plaintext; the boundary is the
  restricted account and the environment's secrets ([`ops/previews.md`](../../ops/previews.md)).
- **Previews have no basic auth** (the owner's decision, 2026-11-11, recorded on #1074): see above.
