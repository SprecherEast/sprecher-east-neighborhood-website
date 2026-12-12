# Development Principles

Engineering principles for building and maintaining this codebase. They apply to everyone who
changes it, human or AI agent.

Split by topic so a task loads only the part its files need (#1590). This entry is what every code change meets; the parts load by themselves when a file they govern is read, written or edited (for work that opens no file, run `npm run agent-context -- --for <file>`, [why](writing-rules.md#loading-caveat)), and any of them can be read by hand:

- [Saving, validating and failing](development-server-code.md): persist before side effects, validate at boundaries, fail explicitly. For application, domain, data, CMS, routes, shared platform code and scripts.
- [Props, visual checks and speed](development-ui.md): prefer props over re-fetching, visual QA and browser tests for UI changes, fast by default. For components, pages, styles, data reads and the browser tests.
- [Documentation](development-docs.md): documentation is code, and documentation follows behavior. For guidelines, role guides, skills, notes, the pull request template and other docs.

Documentation follows behavior (guard rail 9): a change in what a visitor, an editor or an agent gets changes the note that describes it in the same pull request. How to decide is in [Documentation](development-docs.md#documentation-follows-behavior); the `Behavior change:` line in the PR description, `PR Policy` and `Knowledge sync` enforce it.

## Native First, Then Plugins, Then Our Code

The owner's rule (#262): never reinvent the wheel. Before any feature, go down this ladder in
order and stop at the first step that does the job:

1. **Native features and configuration.** What Payload, Next.js and React already do, often with
   one config option: auth (`verify`, forgot and reset password, lockout), hooks, access control,
   jobs, email adapters, routing, caching, server actions, metadata, images. Also the
   dependencies we already have: Radix, `cva`, `clsx` and `tailwind-merge`, `react-hook-form`,
   `lucide-react`. Read the docs for the version in `package.json` (Payload:
   https://payloadcms.com/llms-full.txt).
2. **Official plugins and adapters.** `@payloadcms/*` and the frameworks' own packages, including
   ones we don't use yet.
3. **Well-established, free, open-source plugins or libraries** that meet the package rules in
   [security](security.md#before-adding-any-new-package). Prefer one that does more than we need
   over a narrow one we'd have to extend.
4. **Our own code**, only when nothing above fits because the need is specific to this site. It
   goes in the owning module's `domain/` and `application/`
   ([architecture](../architecture/README.md)).

**Write the findings down** before writing custom code: on the issue, one line per step saying
what was checked, with a link, and why it doesn't fit.

**This is a guide for judgment, not a hard gate.** Be reasonable and proportionate: don't decide
by reflex that a plugin always wins, or that our own code always does. When the choice between a
plugin and our own code is a technical trade-off, decide it yourself and record the reasoning on
the issue. Only a genuine product trade-off, a meaningful cost, a legal or privacy commitment,
or a decision established best practice can't reasonably resolve goes to the owner (label
`needs owner`), with the findings and a recommendation
([`AGENTS.md`](../../AGENTS.md#ground-rules), #315).

Using a plugin doesn't skip the architecture: its setup lives in the owning module's `cms/` and is
composed in `payload.config.ts`, and the module's own types still face the rest of the site. The
enterprise layering is intentional.

## SOLID Principles

- **Single Responsibility**: Each module, component, collection, and function does one thing well. A form handler validates and persists — it doesn't also send emails (that's a hook).
- **Open/Closed**: Extend behavior through hooks, plugins, and composition — not by modifying existing modules. Payload hooks and the Next.js proxy (`src/proxy.ts`, Next 16's name for middleware) are the extension points.
- **Liskov Substitution**: Data access functions return consistent shapes regardless of the underlying source. Shared components are interchangeable without breaking layouts.
- **Interface Segregation**: API responses and component props include only what the consumer needs. Use Payload's `select` and `depth` parameters. Don't pass entire objects when 3 fields suffice.
- **Dependency Inversion**: Business logic depends on abstractions (Payload Local API, data layer interfaces), not concrete implementations (raw SQL, direct file reads).

## Payload CMS Template Architecture

See [`payload-cms.md`](payload-cms.md) for detailed collection, block, hero, hook, and field patterns.

## Configuration Over Code

Values that vary between environments or could change over time must not appear as literals in source code. This includes service URLs, email addresses, feature flags, API endpoints, and thresholds.

- Environment-specific values go in `.env.local` and are read via `process.env`
- Application constants that are shared across modules go in dedicated config or constants files
- CMS-configurable values (form fields, email templates, notification recipients) belong in the CMS admin, not in code

## Use the Type System

- When installing packages with separate type definitions (`@types/*`), verify that major versions are compatible
- Prefer packages that ship their own types over separate `@types/*` packages
- Never suppress TypeScript errors with `as any` or `@ts-ignore` — fix the underlying type issue

## DRY — Don't Repeat Yourself

**Before writing any logic inline, search for an existing shared abstraction.** This codebase has utilities, components, and wrappers for common patterns. Using them is mandatory — duplicating their logic inline is a bug, not a shortcut.

The search order:

1. **Shared utilities** (`src/platform/lib/`, `src/platform/seo/`) — URL handling, metadata, formatting, data transforms
2. **Shared components** (`src/platform/ui/`, `src/platform/richtext/`) — UI rendering, links, media, rich text, structured data
3. **Reusable field configs** (`src/platform/payload/link.ts`, `src/modules/site/cms/`, and Payload's `slugField()`) — slug, link, hero field groups
4. **Access control helpers** (`src/platform/payload/`) — auth and permission checks

If no abstraction exists for a pattern you need more than once, **create one first** as a shared utility or component, then use it everywhere. Never copy-paste logic between files.

Examples of violations this rule prevents:

- Reading `process.env.NEXT_PUBLIC_SERVER_URL` directly → use `getServerSideURL()` from `src/platform/lib/getURL.ts`
- Writing `dangerouslySetInnerHTML={{ __html: JSON.stringify(...) }}` → use `JsonLd` from `src/platform/ui/JsonLd.tsx`
- Duplicating Payload access control logic → use helpers from `src/platform/payload/roles.ts`
- Repeating OpenGraph defaults → use `mergeOpenGraph()` from `src/platform/seo/mergeOpenGraph.ts`

Constants, configuration, enum values, and type definitions used in multiple places must also be defined once and imported everywhere. Duplication across files leads to silent inconsistency.

## Respect Template Conventions

See [`docs/architecture/`](../architecture/README.md) for where new code belongs, and
[`payload-cms.md`](payload-cms.md) for the Payload patterns (collections, blocks, heroes, hooks,
fields).

## Fix Everything You Touch

When modifying a file, fix all issues in it — not just the ones related to the current task. Pre-existing problems (wrong abstractions, inline SVGs, raw HTML where components exist, hardcoded colors) are bugs. Leaving them means they ship to production. The rule: **if you read a file and see something wrong, fix it in the same PR**.

This also applies during code review. Every review finding must either be fixed or encoded as a rule so it doesn't recur. A new rule is a policy change: unless the owner asked for it, file it labeled `needs owner` ([`change-workflow`](../../.agents/skills/change-workflow/SKILL.md#the-path-to-main), step 3).

## Keep Dependencies Lean

Before adding a new package:

- Check if the framework or an existing dependency already provides the capability
- Verify the package is actively maintained (recent publish, healthy download count)
- Run `npm run audit:prod` after installation
- Prefer well-established packages over newer alternatives with smaller ecosystems
