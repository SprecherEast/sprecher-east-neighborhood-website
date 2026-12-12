# Development: documentation

Part of the [development principles](development.md), split by topic so a task loads only the part its files need. The principles every code change meets (the ladder, SOLID, configuration, types, DRY, fixing what you touch, dependencies) are in [`development.md`](development.md); the rules here bind the same way.

## Documentation Is Code

Code examples in guidelines (`docs/guidelines/`), skills (`.agents/skills/`), role guides (`docs/roles/`), pattern libraries, and tool adapters are templates that developers adapt — they must follow the same standards as production code. Every rule that applies to source files also applies to code snippets in documentation: use project components, use design tokens, follow React patterns, respect linting and formatting. If a snippet would fail a code review in a PR, it doesn't belong in the docs either.

## Documentation Follows Behavior

A change alters behavior when a visitor, an editor or an agent would get something different: what
is shown, sent, stored, allowed or limited, or how a screen, field, route, job or tool works. Then
the note or doc that describes it changes in the same pull request. When nothing like that changes,
the pull request says so: `Behavior change: none` and a reason that is true of the diff.

- Decide by what someone using the site, the CMS or the agent tools would notice, not by which
  folder changed. A mapped folder does not by itself mean behavior changed.
- A good reason says why nothing observable changed, not that the change is small.
- Do not edit a note only to satisfy the check. If the note is still true, the true statement is
  the declaration; if it is no longer true, fix the note.
- **No mapped note:** code the knowledge map does not list has no note to update. Change the
  doc that describes it (a guideline, `docs/project.md` or its parts, a skill), or declare
  `Behavior change: none`; `Knowledge sync` fails a behavior change with neither. It accepts any
  changed doc, so the reviewer judges that it is the relevant one. Having no note is never a reason
  to skip this. A shared UI component is the exception: it always has its own or its group's note
  ([the component rule](../ui/component-set.md#rules-every-component-follows)); the component-note
  test covers `src/platform/ui` only.
- Before opening the pull request, run the local check (`npm run knowledge:check`) and read each
  note the diff maps to against the diff.
- The reviewer checks the reason against the diff. A reason the diff does not support is a **Blocker**.
