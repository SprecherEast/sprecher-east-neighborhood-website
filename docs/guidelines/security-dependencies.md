# Security: dependencies

Part of the [security guidelines](security.md), split by topic so a task loads only the part its files need. The rules every change meets (packages, input, personal data, secrets) are in [`security.md`](security.md). The rules here bind the same way: they are what to follow during development.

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

## GitHub Security Features (Active)

- Secret scanning: detects leaked credentials in commits
- Push protection: blocks pushes containing secrets
- Dependabot alerts: flags vulnerable dependencies
- Dependabot security updates: auto-PRs for vulnerable deps
- Dependabot grouping: patches and minors batched to reduce PR noise
- CodeQL: semantic code analysis on every PR
- Dependency audit: CI blocks PRs with high/critical npm vulnerabilities

Fix CodeQL findings before merging, and review Dependabot PRs promptly.
