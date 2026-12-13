# Port epic: the Per-request memo adapter

- **Date:** 2026-12-12
- **Issues and PRs:** #1856, #1858

Step 2 of the Port epic (#1856, #1858), within the same decisions: the Per-request memo adapter is built in Platform services (`src/platform/service/requestMemo.ts`) and Events' `server.ts` uses it in place of React's `cache`; News, Site pages and Roadmap move their `cache` calls to their own `server.ts` with it; §3.2 says how.
