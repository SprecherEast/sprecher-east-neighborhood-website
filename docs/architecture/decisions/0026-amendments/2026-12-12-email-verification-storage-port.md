# Email verification: its storage port

- **Date:** 2026-12-12
- **Issues and PRs:** #1885, #1887

Step 1 of the Email verification epic (#1885, #1887), within the same decisions: its storage port is built (`ConfirmationStore`, one read for now) with a Payload store and a fake held to one contract suite, bound in `server.ts`; the confirm page's use case no longer imports `server-only` or `data/`, so L3 and L4 count 1 fewer each, and lint holds the area with no baseline entry.
