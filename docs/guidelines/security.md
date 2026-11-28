# Security Guidelines

## Agent Security Rules (MUST follow during development)

### Before adding any new package

1. Check the package on npm — look at weekly downloads, last publish date, and maintainer count
2. Prefer packages that are widely used (>1M weekly downloads) and actively maintained (<6 months since last publish)
3. Run `npm run audit:prod` after every `npm install` — if new vulnerabilities appear, fix them before committing
4. Avoid packages with known CVEs. If a CVE exists, check if a patched version is available first
5. Prefer built-in Node.js/Next.js features over third-party packages when possible (fewer deps = smaller attack surface)

### When writing code

- Never use `eval()`, `Function()` constructor, or `dangerouslySetInnerHTML` directly — use safe shared wrappers instead (e.g., `JsonLd` component for structured data). Input that seems trusted today can become untrusted as the codebase evolves.
- Never interpolate user input into SQL, shell commands, or URLs — always use parameterized/template-safe methods
- Validate and sanitize all user input at system boundaries (API routes, form handlers)
- Use `encodeURIComponent()` when building URLs from user input
- Never log sensitive data (passwords, tokens, API keys, PII) — even in dev
- Use `overrideAccess: true` only in server-side Payload reads (never expose raw Payload queries to the client)
- Set appropriate CORS headers on API routes
- Never disable TypeScript strict checks or ESLint security rules to make code compile

### No PII in source code

- Never hardcode real email addresses, phone numbers, or personal names in source files
- Use environment variables for all email addresses (sender, recipient, reply-to)
- `.env.local.example` must use placeholder values (`you@example.com`, `no-reply@example.com`) — never real addresses
- Console logs must never include user-submitted PII (names, emails, addresses) — log only non-identifying metadata (subject, message length, timestamp)
- Sanitize user input before placing it in email headers — strip CR/LF and control characters to prevent header injection
- When validating select/dropdown values server-side, whitelist the allowed values — never trust client-submitted strings
- Seed data passwords must use `process.env.SEED_PASSWORD || crypto.randomUUID()` — never hardcode passwords like `'password'`
- All seed email addresses must use `@example.com` domain — never use real addresses

### When handling auth and sessions

- `PAYLOAD_SECRET` must be a strong random string (32+ chars) for JWT signing
- Payload handles session cookies natively via httpOnly JWT cookies
- **Sign-in length** (#587): a sign-in lasts two hours. The sign-in form's "Keep me signed in for 7 days" box, unticked by default so a shared computer stays safe, makes the token, the stored session and the cookie last 7 days (`src/modules/accounts/data/rememberedSession.ts`). It runs only after Payload accepted the password, so the lockout and the single generic failure are unchanged, and the session keeps its id, so signing out revokes it. The owner asked for it (2026-11-02, Claude chat, recorded on #587). Change the length only in `src/modules/accounts/domain/sessionLifetimes.ts`.
- Payload's built-in access control protects routes and data. Use the correct read access per collection type: `authenticatedOrPublished` for draft-enabled content (shows drafts to admins/editors, published to everyone else), `anyone` for public utility collections (Categories, Media, TeamMembers) that have no draft workflow.
- Never store tokens or secrets in localStorage — use httpOnly cookies (Payload handles this)
- Never expose user roles or permissions in client-side JavaScript beyond what's needed for UI
- **Never surface raw backend errors on auth endpoints** — login, password reset, and registration must show fixed generic messages to prevent account enumeration and information leakage. Log raw errors server-side for debugging, never render them in the UI.
- **RBAC is enforced via `src/platform/payload/roles.ts`**: All access control uses role-based functions (`isAdmin`, `isAdminOrEditor`, `isAdminOrSelf`, `isAdminFieldAccess`, `isAdminOrEditorFieldAccess`). The old `authenticated.ts` and `authenticatedSelf.ts` files are deleted — never recreate flat access checks.
- **Five roles** (#520): `admin` (full access), `editor` (content CRUD, admin panel), `guest` (read published, own profile only: has an account; the email is verified by link, but nobody has checked the home address), `resident` (a verified neighbour; same access as `guest` until residency checks exist, #314), `agent` (an automated account: reads published content and suggests events and posts through its MCP key, #336). Default for new users is `guest`; no code path creates a `resident` except an admin setting it. The owner chose the names (2026-10-31, voice session with Claude, recorded on #520): the default role is `guest`, alongside `resident` and `admin`; editor stays as it is and there is no contributor role. The first account created on an empty `users` collection is an `admin` (`firstAccountIsAdmin`, a `beforeChange` hook, #354), so a fresh install or a restore onto an empty database has someone who can open `/admin`; every later account is a `guest` and only an admin changes a role. The public sign-up never promotes: it passes `context.signUp`, which the hook skips, so only Payload's own first registration at `/admin` makes the first admin. Role checks trust only principals from `users` (`ACCOUNTS_COLLECTION`): an MCP API key can also authenticate a REST request as the key document itself, and it then counts as signed out, even where its id matches an account's.
- **Users collection access**: `admin: isAdminOrEditorBoolean`, `create/delete/unlock: isAdmin`, `read/update: isAdminOrSelf`. The role field has field-level access (`isAdminFieldAccess`) so only admins can assign roles. **Your own email changes only through the confirm-by-link flow** (#555): `requireConfirmedEmailChange` refuses a new email on the requester's own account (REST, GraphQL, `/admin`, Local API with `overrideAccess: false`) unless server code set `NEW_EMAIL_CONFIRMED` in the request context after the new address was confirmed. Payload sends a verification link only on create, so without it an update would keep the account marked verified. An admin changing another account's email is unaffected.
- **Agent access over MCP** (#336): agents reach the CMS only at `/api/mcp`, through Payload's official MCP plugin (`src/modules/agents/cms/mcp.ts`). The owner asked for it (2026-10-24, Claude Code session, recorded on #336). Each request carries an API key that acts as one `agent` account, so collection access, not just the key's checkboxes, decides what it may do: find published events, posts and categories; suggest events and posts with the `submitSuggestion` tool (always an unpublished `suggested` draft, as the agent, `overrideAccess: false`; it links existing categories only, and the draft's image is a category's default image from the site's own media, never an upload, #363); add items for editors to its run with `reportItem`, which never changes the content it points at; create, read and update its own `agent-runs`. The plugin's raw create is off for events and posts, and every tool argument has a size cap ([agent access](../architecture/agent-access.md)). It can never update, publish or delete content, nor read `users` or `form-submissions`. Every find answer is rebuilt from an allowlist (`AGENT_VIEWS` in `src/modules/agents/cms/agentViews.ts`, checked against the generated types), so no author, email or rich text reaches the model. A key stops working if its account is no longer an agent. Each connection gets 120 requests a minute, counted before the key is looked up, and each key 60 (`MCP_LIMITS`), then 429. An agent's review items are separate documents it can't change, and its run's identity can't be rewritten after the run starts. Agent accounts can't sign in with a password (`noPasswordSignInForAgents`), so the key, which an admin can delete, is their only credential. Keys are created in Admin and never written to the repo or an issue. Caddy caps `/api/mcp` request bodies at 256 KB with the form endpoints (#124).
- **OAuth sign-in for MCP clients** (#1501, [decision 0023](../architecture/decisions/0023-mcp-oauth-sign-in.md), [agent OAuth](../architecture/agent-oauth.md)): the owner chose the established `@node-oauth/oauth2-server` for the security-critical parts with a thin layer of our own, reusing the Payload account and the MCP's access rules (2026-11-26, voice session, recorded on #1501). An AI tool signs in to `/api/mcp` with the authorization code and PKCE S256 only (`plain` and no PKCE are refused); the 401 carries `WWW-Authenticate` with `resource_metadata`. Clients are registered by hand by an admin, each bound to one `agent` account, public (no secret), with exact redirect addresses (only an `http` loopback address may vary its port); there is no registration endpoint. An address that does not match is shown on the site, never redirected to. The request must name the MCP address as `resource`; the token stores it and every call checks it, so a token for any other address is refused. The tool opens `/oauth/authorize` from its own site; that page reads no session and shows only who is asking and a link on to `/oauth/approve`, which carries the checked request and nothing secret and checks it all again on a request from this site. Our own check ignores the session on any request from another site (`isFromAnotherSite`, used by `getViewer`), because from Payload 3.94 Payload's CSRF check accepts the cookie on a top-level visit from another site; on a same-origin or same-site visit, or a typed address, Payload reads it, so a page on a sibling subdomain counts. Only a signed-in admin sees the approval there; a visitor is sent to log in and back to the same request (the log in page returns only to a path on its allow list, never another address). Both pages send `frame-ancestors 'none'` (`NO_FRAMING_PATHS` lists `/oauth/authorize` and `/oauth/approve`, pinned in `src/app/apiHeaders.test.ts` and read from the response by `e2e/connection.spec.ts`), so a page on a sibling subdomain, such as a pull request preview, cannot frame the approval and have it clicked, and each visit is limited per connection. The buttons are server actions carrying a ticket, an HMAC over the admin, the request and a ten-minute expiry. A code lasts two minutes and is spent by its first try, a wrong verifier included; an access token an hour; a refresh token is replaced on each use, and a reused one, or two at once, revokes the whole family (everything from one approval): the revocation is one `UPDATE`, saving tokens checks the family before and after and refuses and revokes what it saved if it has ended, and every use checks the family again, so the request that got in first is cut off too. Codes and tokens are random 256-bit values stored only as an HMAC with `PAYLOAD_SECRET`, in two admin-only collections whose rows nothing creates or edits through the API except to revoke, which cannot be undone; they are accepted only in the `Authorization` header, answered with `no-store`, and never logged. An OAuth token acts as its client's agent account with the scopes its client holds (below), must still be an agent at every call, and never publishes. `/oauth/token` takes two grants, refuses a field sent twice with `invalid_request` (RFC 6749 section 3.2), 30 requests a minute per connection, and answers only OAuth error names, reading no more than 8 KB of body as it arrives. Moving a client to another agent account revokes its tokens. An API key is checked the same way for its scopes and expiry (below). Admins revoke a row, switch the client off or delete it. Caddy must pass `/.well-known/` to the site (#1508).
- **Sign-up** (#187): `POST /api/users` stays admin-only. Visitors sign up only through the accounts module's server action, which calls the Local API `create` with `overrideAccess: true` and builds the data itself: the role is always `guest`, and nothing else the visitor sends reaches the account. Before creating it, the action runs the same Turnstile robot check as the contact form and checks in-memory limits (5 attempts per connection and 20 site-wide per hour, `SIGN_UP_LIMITS`). `auth.verify` is on, so a new account can't sign in until Payload's one-time link is opened, and `noResetEmailWhileUnverified` sends it no reset email until then. If the verification email fails, the action deletes the unverified account it just stored, so the address isn't stuck. Accounts an admin creates in `/admin` also start unverified and get the link. Sign-up and verification answer the same whether or not an account uses the email.
- **Forgot password** (#282): only the site's `/forgot-password` server action reaches Payload's `forgotPassword`. It runs the same guard as sign-up (`createRequestGuard`: 5 requests per connection, the Turnstile robot check, 30 site-wide per hour, `RESET_REQUEST_LIMITS`), then answers at once and runs Payload in Next's `after()`, so an existing and an unknown email take the same time. `forgotPasswordFromSiteOnly` refuses the operation over REST and GraphQL (403 for every email), and `/admin/forgot` redirects to the site's page.
- **Scopes for each connected AI tool** (#1499, [decision 0023](../architecture/decisions/0023-mcp-oauth-sign-in.md), [agent OAuth](../architecture/agent-oauth.md#scopes)): every OAuth client and every MCP API key holds named scopes, `read` (find published events, posts and categories) and `suggest` (the two tools and the agent's own run log, which both attach to), and an optional expiry; a new one gets `read` only, a key that existed before scopes got both (its rights then), and a record with none is refused on save. A scope only narrows: the settings the plugin serves are rebuilt as the overlap of the scopes and the key's own boxes or the address's options, so a tool outside the scopes is never offered or run, and the agent account's collection access stays the final word. No scope allows create, update or delete of events, posts or categories, and `publish` is a reserved name that cannot be given and grants nothing (#1502 owns the gated publish path). A call to a tool the scopes do not cover is answered `403` with `WWW-Authenticate: Bearer error="insufficient_scope", scope="<needed>"`; the discovery documents and the `401` advertise every scope so a standard client can ask for what it needs (the client's record caps what it is given, and a new client holds `read` only), and a request naming a scope we do not know is refused (`invalid_scope`). A token carries at most what its client's record allows and what was approved, and the record is read at every request, so narrowing, expiring or switching off one client applies on its next call and leaves the others working; an expired client's tokens and refresh tokens stop. Nothing here is a secret: keys and tokens stay hashed or encrypted and never appear in a log or an answer.
- **Sign in with Google** (#188, [decision 0020](../architecture/decisions/0020-social-sign-in.md)): the owner left the library choice to us (2026-10-24, Claude Code session, recorded on #188) and later asked for established plugins or libraries rather than custom OAuth code, and for this approach not to be treated as chosen until he decides (2026-11-05, recorded on #312), so the record is Proposed. The accounts module's `/auth/google` routes use `openid-client`, which checks `state`, the `nonce`, PKCE and the ID token; the flow cookie is signed, HttpOnly, SameSite=Lax (the return from Google is a cross-site GET), cleared after one use, ten minutes, and in production `__Host-` prefixed (Secure, `Path=/`, no `Domain`) so a sibling subdomain can't plant one; its flags and Payload's auth cookie's come from one helper reading `users.auth.cookies` (`data/authCookies.ts`). Starting and finishing a sign-in are rate limited per connection only, with no site-wide cap and no robot check (a cap anyone can fill, since a script can replay a valid flow cookie for ten minutes, would switch Google off for every neighbor); a botnet can still make many per-connection-limited requests, each costing at most one call to Google. Google is on only when both its keys are set in `.env.local`. The identity is Google's subject (`googleSub`: unique, `serverOnlyFieldAccess`), never the email, and no account is linked by its email alone: an account that uses Google's verified email is connected only after its password checks out at `/auth/google/connect`, or from the account's own signed-in session with a recent sign-in (#1338, below). Google is refused unless `email_verified` is true, and a new address gets a verified `guest` account, never a resident: signing in with a provider doesn't establish residency (#314). A locked, unverified or agent account is never signed in to. Every create forces `guest` (`guestOnlyFromProviders`), counts against `SIGN_UP_LIMITS`, and never sets residency. Failures show fixed messages on `/login`; the provider's text is never shown or logged: a failure logs only the error's class name.
- **Connect Google to an account with a password** (#1338, [decision 0020](../architecture/decisions/0020-social-sign-in.md)): the owner asked for it at sign-in with a one-time password step, and for a second way from the account page (2026-11-20, voice call with Claude Code, recorded on #1338). Google alone never signs in to an existing account, and no account is linked by its email alone. At sign-in, Google's subject and verified email wait server-side in a collection closed to every API (`social-link-requests`), for ten minutes, tied to the browser by the flow's `__Host-` cookie, which carries only the row and is signed under its own key. The record is taken once by a conditional update before the password is looked at, on every try. The password goes through Payload's own login (limits and lockout, #140; a locked, unverified or agent account refused), the account is the one whose email Google verified and never one the person types, and every refusal is one fixed failure that doesn't say whether an account exists. From `/account`, the flow is bound to the session's account inside the signed cookie, the session must be a recent sign-in (the same rule as adding a passkey, checked at start and at finish), and Google must have verified the email on this path too, and the callback attaches Google to that session's account only. The start (`/auth/google/link`, a GET) ignores the session on a request from another site (`isFromAnotherSite`, #1597) and sends the person to `/account`, so another site's link can't start a connect. The finish reads the session on Google's return, which is a cross-site visit: that is safe because the flow is this browser's signed cookie with `state` and PKCE, its account must be the session's, and the sign-in must be recent; Payload reads the cookie there from 3.94 (before, the finish never saw the session and answered "sign in again"). The link is written by one conditional update, only while the account has none, on a unique column, so one Google identity is on one account. A note with the time and no link goes to the account's address. `/auth/google/connect` sends `frame-ancestors 'none'`.
- **Sign in with a passkey** (#1315, [decision 0021](../architecture/decisions/0021-passkey-sign-in.md)): the owner approved passkeys, the thin layer on `@simplewebauthn/server` and keeping the steps switched off until he turns them on (2026-11-19, Claude session, voice then confirmed in text, recorded on #313). Off unless `PASSKEYS_ENABLED=true` (read only in `data/passkeySettings.ts`); off, the button and routes refuse with the one fixed failure and the library isn't called. The relying party ID and the one expected origin come from the configured site address, never a request header. Passkeys are discoverable and need the device's screen lock, so the options name no account and there is no email to probe. A challenge is random, stored on the server, tied to the browser by a signed `__Host-` SameSite=Strict cookie holding only its row, and taken once by a conditional update before the answer is checked, so a replayed, expired or copied one fails. The library (through `data/webauthn.ts` only) checks signature, challenge, origin, relying party ID, screen lock and counter; the answer is also refused when the browser marks it cross-origin or its ID isn't the stored one. Then the answer's user handle must equal the credential owner's, and the owner must not be locked (#140), unverified or an agent (#336). Every refusal is one fixed message that says neither which check failed nor whether an account exists. Asking for options is limited per connection only, with no site-wide count (a cap a script can fill would switch passkey sign-in off for every neighbor) and no robot check, because a real authenticator holding a registered key is needed to answer; each request stores one challenge row that expires in five minutes and is purged hourly. Success starts Payload's own session through the code Google sign-in shares (`startSessionFor` in `data/session.ts`), honoring "Keep me signed in", so `/admin`, sign-out, lockout and `local-jwt` work as before and nothing is added to Payload. `/login` sends `frame-ancestors 'none'` as `/account` does. Email and password and forgot password are never turned off by passkeys, so losing every passkey never locks anyone out. **Removing one** (#1316): the "Passkeys" card on `/account` lists the account's own passkeys and removes one after a confirmation; it needs a recent sign-in, the same rule and "Log in again" button as adding a passkey, a policy change within the owner's #313 sign-off that closes the open question in decision 0021 (a thief in a stolen session can't remove the passkey that lets the owner back in). Only the passkey's id is sent and parsed again; the account comes from the session, and another account's passkey is refused like a missing one and left in place. The account's address gets a note with the name and time and no link, also when an admin deletes a passkey in `/admin`. Only an error code or fixed reason is logged, never the browser's answer, the challenge, a key or an email.
- **Robot check keys in production** (#869): the deploy's preflight stops when either Turnstile key is missing from the server's `.env.local` (`.github/scripts/robot-check-gate.sh`), because the verifier treats missing keys as "off" and logs only a line. The explicit opt-out is the repository variable `ALLOW_NO_ROBOT_CHECK=true`, which is the owner's decision alone (an agent asks him, with the `needs owner` label, and records the change on an `infra` issue first): the deploy then goes out and shows a warning on every run. Only presence is checked, not validity. Local development, the end-to-end tests and `next build` outside the deploy keep running without keys (the check is off there); `next.config.js` still refuses a build with only one key. A missing check is a second layer lost, not an open door: contact messages are held until the sender confirms their email and sign-up needs a confirmation link.
- **Site-wide limits on public account forms** (#292): sign-up and forgot password each count requests site-wide per hour, once they pass the robot check, to protect the email quota. Someone who gets that many requests past the robot check in an hour blocks the form for everyone until the hour is up; the owner accepted that trade-off (2026-10-23). The per-connection limit is counted before the robot check. Change the limits only in `src/modules/accounts/domain/requestLimits.ts`, and update this line with them.
- **Content collections** (Pages, Posts, Events, FAQ, Resources): use the shared `draftContentAccess` from `src/platform/payload/draftContentAccess.ts` (`create/update/readVersions: isAdminOrEditor`, `delete: isAdmin`, `read: authenticatedOrPublished`). Never copy its fields into a collection. Posts and Events use `suggestibleContentAccess` from the same file: the same, except that an agent may also `create`. `holdSuggestions` stores whatever a non-staff account creates as an unpublished draft with review status `suggested`, and requires its source (#123).
- **Utility collections** (Categories, Media, TeamMembers): `create/update: isAdminOrEditor`, `delete: isAdmin`, `read: anyone`. TeamMembers' `email` field is field-level `read: isAdminOrEditorFieldAccess`, so it never reaches the public API.
- **Plugin collections**: Search → `update/delete: isAdminOrEditor` (staff can reindex; the plugin's own sync bypasses access). Media folders → `isAdminOrEditor` for all ops. Redirects → `isAdmin` for all ops. Forms → `anyone` for read (visitors need the field definitions to fill a form in; with restricted read the public contact form rendered empty), `isAdminOrEditor` for create/update, `isAdmin` for delete; the `emails` field (recipients, reply-to, templates) is field-level `isAdminOrEditorFieldAccess`. Form submissions → `isAdmin` for read/update/delete, `anyone` for create (public form submissions). MCP API keys (`payload-mcp-api-keys`) → `isAdmin` for all ops, through `overrideApiKeyCollection`; a key's `user` must be an `agent` account.
- **Audit access control when adding new collections**: Every new collection must use role-based access from `src/platform/payload/roles.ts`. Never use a flat `authenticated` check.
- **Set every operation explicitly**: Payload's default for an operation you leave out is "any signed-in user". A collection must set `read`, `create`, `update` and `delete`, plus `readVersions` when it has versions and `unlock` when it has logins; a global sets `read` and `update`, plus `readVersions` with versions. Jobs set `jobs.access` (`queue`, `cancel`: staff; `run`: admins). This includes plugin and Payload collections where they can be overridden. `src/platform/payload/accessPolicy.test.ts` checks the whole config; update its policy table when access changes on purpose.
- **A field only the server sets refuses writes too** (#299): `hidden: true` hides a field from reads only, and Payload still accepts writes to it from the API. Give it `access: serverOnlyFieldAccess` from `src/platform/payload/roles.ts` (create, update and read all refused), not just `hidden: true`. The server writes it with `overrideAccess: true` or the database adapter. On a collection the public can create, a `beforeChange` hook also overwrites it on create (as `recordSenderEmail` does for `heldEmails`). `accessPolicy.test.ts` fails when a hidden field lets anyone write it, and `src/payload.config.protectedFields.test.ts` sends the writes a visitor or resident could try.
- **Custom routes check the role, not just sign-in**: a route under `src/app/` that changes data or reveals drafts (for example `/next/seed`, `/next/preview`) must check the role with the helpers in `src/platform/payload/roles.ts` and have a test that a resident is refused.
- **When changing roles or adding new roles**: Update `src/platform/payload/roles.ts`, the `role` field options in Users collection (`src/modules/accounts/cms/users.ts`), `ROLES` and the `Role` type (`src/platform/lib/roles.ts`), and generate a migration.

### Secrets management

- All secrets go in `.env.local` (gitignored, never committed)
- System-level env vars (like `HOSTINGER_API_KEY`) are set in the OS, not in files
- Never hardcode API keys, passwords, or tokens in source code
- Use `process.env.VAR_NAME` to access secrets at runtime
- Before every commit, check staged files for accidental secrets (API keys, passwords, connection strings)
- Never commit `.env.local`, SSH private keys, or any other file holding a secret. Secret scanning and push protection block most pushes that contain one, but don't rely on them

## Dependency Security Guardrails

Four layers of protection against vulnerable dependencies:

1. **Agent rules** (during development): Check packages before installing, run audit after install, fix before committing
2. **Pre-commit hook** (local): `npm run audit:prod` (below) warns if production deps have high/critical vulnerabilities
3. **CI pipeline** (PR gate): `npm run audit:prod` blocks merging if any high/critical production vulnerabilities are found; it is `npm audit --audit-level=high --omit=dev` run through `better-npm-audit`, so it also reads the written exceptions in `.nsprc`
4. **Dependabot** (ongoing): Weekly scans with grouped PRs — patches batched together, majors get individual PRs

When fixing transitive vulnerabilities:

- Use `overrides` in package.json scoped to the parent package (not global overrides)
- Dismiss unfixable alerts with a clear comment explaining why (e.g., dev-only, no upstream fix available)
- Document any overrides in PR description so reviewers understand the tradeoff
- When no fixed release exists and no override can help, the one allowed way past the gate is an entry in `.nsprc` keyed by the advisory ID (`GHSA-...`) with `notes` (what it is, why it does not reach visitors, link to the upstream fix) and an `expiry` date. `audit:prod` fails an entry without notes or expiry, or with an expiry more than 45 days out, and an entry stops applying on its expiry date, so the gate goes red again and forces a re-check. Aim for about 30 days. Each entry has an open issue that says how to remove it. A new entry, or a later expiry on an existing one, needs the owner's decision recorded on that issue. `.nsprc` is the only exceptions file: `audit:prod` fails if `.nsprc.js` or `.nsprc.cjs` exists, because better-npm-audit reads those first and they could compute an expiry at run time. Never lower the level, skip the job or list a whole module

## Infrastructure Security

- SSH key-based auth only on VPS (no password auth)
- Caddy handles SSL/TLS automatically when domain is configured
- PM2 runs the app as a managed process (auto-restart on crash)
- The VPS credentials are secrets of the GitHub environment `production`, which only runs from `main` (never in code; [where they live](../../ops/README.md#where-the-deploy-secrets-live))
- **NEVER overwrite `/etc/caddy/Caddyfile`** — always read it first, then ADD new server blocks. The automated exceptions run by every deploy, each refusing any edit that changes more than its own: `ops/caddy-limits.sh` adds an `import` line inside the site blocks that proxy to the app (#124); `ops/caddy-https.sh` adds an HSTS `import` line to the domain's HTTPS block and a `redir` line to the site blocks that serve plain HTTP (#235); `ops/caddy-previews.sh` adds one top-level `import` line for the folder of pull request preview site blocks (#1072); `ops/install-umami.sh` adds one top-level `import` line for Umami's own site block, only after Umami's default admin password is replaced, and each deploy makes the route file it points at a closed 503 block (Caddy reloaded) unless both the Umami and database containers are running (#948)
- Always back up before editing: `cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak`
- Always validate before reloading: `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`
- Live domains (`sprechereast.com`, `www.sprechereast.com`) must NEVER be removed from the Caddyfile
- `ops/preview-caddy.sh` writes only files in the previews folder (`/etc/caddy/previews/`), never the Caddyfile (#1345)
- `ops/developer-site.sh` (#1459, #1530) writes one more file in that folder, `developer.caddy`, the block for `dev.sprechereast.com`, and never the Caddyfile. It serves a folder of static files from `/var/www/sprecher-east-developer` with no proxy, no HSTS import and no form limits; the release's pages and Storybook showcase and then the folder are judged by `ops/developer-site-check.sh` (no link or hard link, no private-by-name file, nothing writable by anyone, no Google font host named in any file, and each font file in the theme's font folder present in the pages as `_next/static/media/<face with underscores>-<suffix>.woff2` and in the Storybook showcase as `<face>-<hash>.woff2`, since Storybook's own Nunito Sans files are in every build) before it is served. The folder must not be inside or above production's, a preview's or Caddy's, the block file is always `developer.caddy` in the previews' folder, and the block goes through the same validate, rename, reload and put-back as a preview's (`caddy_place_block` in `ops/caddy-block-lib.sh`, every step checked, under the shared lock). Its failure is a warning and never fails or rolls back the production deploy. The folder's pages are the static export of the separate `developer/` project (#1530), so the site's own app holds no route for them.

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
  the key can run only the wrapper's six actions. The deploy goes through the wrapper only, checks the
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

## Agents and the rules that bind them

- **Agents never change their own guardrails.** `AGENTS.md`, the tool adapters, `.agents/`,
  `.github/`, `docs/guidelines/`, `docs/roles/` and `docs/process/` set the rules. A change to any of
  them is a pull request the owner decides, and the independent review lists it as a policy change
  ([`change-workflow`](../../.agents/skills/change-workflow/SKILL.md#the-path-to-main), step 3). Wording, link and fact fixes under `docs/process/`
  are not policy changes. `.github/CODEOWNERS` maps these paths to the owner.
- **Code-owner review is not required yet** (#694). The `main` ruleset needs a pull request and the
  checks but no approvals, and agents open pull requests through the owner's own account; GitHub
  doesn't let an author approve their own pull request, so requiring a code owner's approval would
  block every pull request that touches a protected path. It becomes possible when agents have
  their own identity (#106). Until then the rule rests on this file, `AGENTS.md` and the review.
- An agent that coordinates other agents (the chief of staff) may not edit code, push or merge;
  workers still merge their own reviewed pull requests (#695).

## GitHub Security Features (Active)

- Secret scanning: detects leaked credentials in commits
- Push protection: blocks pushes containing secrets
- Dependabot alerts: flags vulnerable dependencies
- Dependabot security updates: auto-PRs for vulnerable deps
- Dependabot grouping: patches and minors batched to reduce PR noise
- CodeQL: semantic code analysis on every PR
- Dependency audit: CI blocks PRs with high/critical npm vulnerabilities

Fix CodeQL findings before merging, and review Dependabot PRs promptly.
