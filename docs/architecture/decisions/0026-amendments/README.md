# Amendments to decision 0026

Decision 0026 changes as the work it describes goes on. Each change to its rules, its reasons or
what it says is built is one short file here, so two pull requests that each record a change never
edit the same line (#1962). The record itself holds the decision and its reasons.

## Add one

Add a file named `YYYY-MM-DD-short-slug.md` in this folder, only when a rule or a decision of 0026
changes or is read differently. Pure progress (a port built, a count that fell) is a status in the
record's section 3.1 and the generated catalog, not an amendment. Use this shape:

```
# What changed, in a few words

- **Date:** YYYY-MM-DD
- **Issues and PRs:** #1234, #1235

One paragraph: what changed, on whose decision and where it was recorded, and where in the record.
```

The file name's date is the `Date` line. List every issue and pull request that made the change.
`scripts/knowledge-map/amendments.test.mjs` checks the name, the date and the references.

## Read them

The files sort by date. Open one to see what changed, when, and which issue and pull request did it.
