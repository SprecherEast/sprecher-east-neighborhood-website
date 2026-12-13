# Decision 0026, area by area

[Decision 0026](../0026-architecture-model.md) holds the architecture model and its reasons. Its
details for each area, the changes the refactoring made to what it says, and how each area's work
moved on are kept here, one file per area, so pull requests that refactor different areas never
edit the same lines (the owner's decision of 2026-12-13, #1962). This follows common practice for
decision records: an accepted record stays fixed, and the detail that keeps changing lives beside it.

## The rule

- **A refactoring step adds one entry to the file of the area whose epic it belongs to,** and
  edits neither the record nor another area's file. A step that builds a shared piece (a kernel
  port, say) for an area's epic goes in that area's file, so two areas' steps never meet in one
  file. `shared.md` holds the steps of the shared code's own epic and changes to the model's own
  rules.
- **The record changes only when the model itself does:** a rule, a reason, or a row of its tables
  3.1 or 3.2 (a new port is a row of 3.2, which `scripts/architecture/ports.test.mjs` holds to the
  model). The pull request says so. Progress is never a reason to edit the record.
- **A new decision gets its own numbered record** in `docs/architecture/decisions/`, not an entry.
- **A new area file** is listed once in the record's section 3.4, in the same pull request.

## An entry

One line at the end of the area's `## Changes` list, oldest first:

```
- **Amended:** YYYY-MM-DD, <which step, with its epic and issue>, <on whose decision, or "within the same decisions">: <what changed, in a sentence or two, and where in the record or code>.
```

A count that fell is not written here: the scan generates the counts into the catalog (#1955).
`scripts/knowledge-map/recordAreas.test.mjs` checks the shape, that every file is listed once in
section 3.4, and that the record holds no dated entry.
