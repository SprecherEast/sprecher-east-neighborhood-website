# Security Guidelines

The rules every code change meets are below. The rest are split by topic and load when the work
touches their files (the load map in [`README.md`](README.md)); open one by hand when your task
needs it and it has not loaded:

| Topic                                                     | Holds                                                                                                                                                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Access control and sign-in](security-access.md)          | Sessions, roles, collection access, sign-up, password reset, social and passkey sign-in, agent access, its scopes, the publish rule and edits on the owner's word, robot check and limits |
| [Dependencies](security-dependencies.md)                  | The four layers against vulnerable dependencies, transitive fixes, GitHub's security features                                                                                             |
| [Server](security-server.md)                              | The VPS, Caddy and PM2 rules, and what each automated script may change                                                                                                                   |
| [Pull request previews](security-previews.md)             | How previews are kept off production: accounts, secrets, copy of content, workflow, sign-in                                                                                               |
| [Agents and the rules that bind them](security-agents.md) | Agents never change their own guardrails; code-owner review; coordinating agents                                                                                                          |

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

### Server requests to addresses it was given

An address the server didn't choose itself (one in an item's text, a form or an agent's call) can
point at the server's own network: its loopback, a private range or a cloud metadata address (SSRF,
[OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)).
So the server asks such an address only through the agents' link check (`LinkCheck`,
`src/modules/agents/data/links/`, #2042), never with a bare `fetch`, and extends that check rather
than writing a second one. It refuses any scheme but http and https, any port but the default,
credentials in the address and local names; it asks only when every address the name resolves to
is public, connects to the address it checked, follows each redirect by hand under the same checks,
never reads the body, and treats anything it can't read as a failure.

### No PII in source code

- Never hardcode real email addresses, phone numbers, or personal names in source files
- Use environment variables for all email addresses (sender, recipient, reply-to)
- `.env.local.example` must use placeholder values (`you@example.com`, `no-reply@example.com`) — never real addresses
- Console logs must never include user-submitted PII (names, emails, addresses) — log only non-identifying metadata (subject, message length, timestamp)
- Sanitize user input before placing it in email headers — strip CR/LF and control characters to prevent header injection
- When validating select/dropdown values server-side, whitelist the allowed values — never trust client-submitted strings
- Seed data passwords must use `process.env.SEED_PASSWORD || crypto.randomUUID()` — never hardcode passwords like `'password'`
- All seed email addresses must use `@example.com` domain — never use real addresses

### Secrets management

- All secrets go in `.env.local` (gitignored, never committed)
- System-level env vars (like `HOSTINGER_API_KEY`) are set in the OS, not in files
- Never hardcode API keys, passwords, or tokens in source code
- Use `process.env.VAR_NAME` to access secrets at runtime
- Before every commit, check staged files for accidental secrets (API keys, passwords, connection strings)
- Never commit `.env.local`, SSH private keys, or any other file holding a secret. Secret scanning and push protection block most pushes that contain one, but don't rely on them
