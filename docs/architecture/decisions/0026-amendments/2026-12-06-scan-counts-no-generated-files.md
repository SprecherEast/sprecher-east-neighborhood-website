# The scan counts no generated file

- **Date:** 2026-12-06
- **Issues and PRs:** #1709, #1753, #1766

The owner's decisions recorded on #1709 and #1753 (#1766): the scan counts no generated or git-ignored file, so the showcase registry (item 25) is generated beside the showcase instead; `server-only` in use cases is an L3 violation tagged as a quick fix, and lint keeps client and browser code from importing a module's `application/` or `data/`, while `domain/` stays open to client code, because it is plain TypeScript with no framework and no guard to replace, and client forms validate with its schemas (this reading was confirmed by the owner on 2026-12-06, #1766); L12 covers `actions.ts`; counts are given as violations at locations.
