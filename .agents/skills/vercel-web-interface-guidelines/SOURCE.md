# Source

Vendored unchanged from Vercel's web interface guidelines (#1261, owner's decision of
2026-12-06):

- Repository: https://github.com/vercel-labs/web-interface-guidelines
- Path: `command.md`, here as `rules/command.md`
- Commit: `434b7f91364665f2f733b310ec54809bf8f37937` (2026-10-05)
- Licence: MIT (Vercel Labs), in [`LICENSE`](LICENSE)
- Copied: 2026-12-06

Upstream has no skill file, so `SKILL.md` is ours: a short wrapper that points to the rules.
Left out: the repository's `AGENTS.md` (the same guidelines as prose; Codex would read a nested
`AGENTS.md` as instructions for this folder) and `install.sh`.

The `web-design-guidelines` skill in `vercel-labs/agent-skills` is not adopted: it fetches these
rules live at each review, so a review could change without a commit here.

**This repo's own rules come first.** Where a rule here differs from
[`AGENTS.md`](../../../AGENTS.md), [`docs/architecture/`](../../../docs/architecture/README.md) or
[`docs/guidelines/`](../../../docs/guidelines/README.md), the repo wins. Known differences, found
by reading the rule file against the guard rails:

- Raw `<img>`, `<a>`, `<button>`, `<input>` and inline SVG in the examples: feature code uses the
  UI kit (`Media`, `Link`, `Button`, `Field`) instead; the rule behind each example still applies.
- Colour and motion values come from theme tokens, never literals.
- "Content & Copy" (Title Case, "Second person; avoid first person", `&` for "and") is
  overridden by the [brand voice](../../../docs/guidelines/brand-voice.md).
- A rule that needs a package we don't use yet (for example `virtua` or `nuqs`) goes through the
  [package rules](../../../docs/guidelines/security.md#before-adding-any-new-package) first.

The upstream text is kept as it is; the "Documentation Is Code" rule doesn't apply to it. Don't
edit vendored files; record a difference here instead.

To update: copy `command.md` from the latest upstream commit to `rules/command.md`, update the
commit and date above, and note what changed in the PR.
