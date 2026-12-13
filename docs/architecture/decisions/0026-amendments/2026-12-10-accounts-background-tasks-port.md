# Accounts: the Background tasks port

- **Date:** 2026-12-10
- **Issues and PRs:** #1834, #1835

Step 1 of the Accounts epic (#1834, #1835), within the same decisions: the Background tasks port is built, a kernel type (`src/platform/lib/backgroundTasks.ts`) that a use case takes as an argument, with its Next.js adapter in Platform services (`src/platform/service/nextBackgroundTasks.ts`), bound by Accounts' `server.ts` and `actions.ts`, and a queued double for tests; the six Accounts use cases that sent mail with Next's `after()` no longer import `next/server`, so L3 counts 6 fewer; §3.2 says how.
