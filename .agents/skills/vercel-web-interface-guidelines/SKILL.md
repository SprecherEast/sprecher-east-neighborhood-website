---
name: vercel-web-interface-guidelines
description: Checks UI code against Vercel's Web Interface Guidelines, checkable rules on accessibility, focus, forms, animation, typography, images, performance, touch, dark mode and copy. Use when reviewing or writing a change to components, pages, styles or markup, and in the self-review and pull request review of any UI change. Not for how the finished page looks in screenshots (visual-design-review) or for React performance and component APIs (the other Vercel skills).
---

# vercel-web-interface-guidelines

Vercel's rule file for web interfaces, kept here unchanged at a fixed commit
([`SOURCE.md`](SOURCE.md)). The rules are in [`rules/command.md`](rules/command.md); read that file
and check the files in the change against it. Its `$ARGUMENTS` line means the files under review.

1. List the changed UI files: components, pages, styles and markup.
2. Read [`rules/command.md`](rules/command.md) and check each file against its sections, then its
   anti-patterns.
3. Report as the file's output format says: grouped by file, one `file:line` finding each,
   terse, nothing for a file that passes.

**This repo's own rules come first.** Where a rule here differs, the repo wins: the UI kit
instead of raw tags, theme tokens, the [brand voice](../../../docs/guidelines/brand-voice.md)
for copy, and [`docs/guidelines/`](../../../docs/guidelines/README.md) in general. A finding that
follows upstream against a repo rule is not a finding. When a difference repeats and `SOURCE.md`
doesn't list it, propose it as a policy change ([`change-workflow`](../change-workflow/SKILL.md#the-path-to-main), step 3) and don't edit `SOURCE.md`
on your own.

This skill checks code against rules. How the page looks at each width and in each theme is the
[`visual-design-review`](../visual-design-review/SKILL.md).
