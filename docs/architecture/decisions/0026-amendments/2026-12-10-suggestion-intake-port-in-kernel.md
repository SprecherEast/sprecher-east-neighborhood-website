# The Suggestion intake port lives in the kernel

- **Date:** 2026-12-10
- **Issues and PRs:** #1869, #1870

From the Events and News epic for AI agent access (#1869, #1870), within the same decisions: the Suggestion intake port is declared once in the shared kernel (`src/platform/lib/suggestions.ts`), not in each area, because Events and News each bind the same contract; it has no caller yet, so no count changes; §3.2 says how.
