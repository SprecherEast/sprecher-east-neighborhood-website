# Decision 0026: Accounts

This file is the part of [decision 0026](../0026-architecture-model.md) for Accounts: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/accounts`
- **Epic:** #1834

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-10, step 1 of the Accounts epic (#1834, #1835), within the same decisions: the Background tasks port is built, a kernel type (`src/platform/lib/backgroundTasks.ts`) that a use case takes as an argument, with its Next.js adapter in Platform services (`src/platform/service/nextBackgroundTasks.ts`), bound by Accounts' `server.ts` and `actions.ts`, and a queued double for tests; the six Accounts use cases that sent mail with Next's `after()` no longer import `next/server`, so L3 counts 6 fewer; §3.2 says how.
- **Amended:** 2026-12-10, step 2 of the Accounts epic (#1834, #1838), within the same decisions: Accounts' storage port is built for its four password flows (forgot password, reset from a link, password sign-in, changing your own password), in `domain/ports.ts`; a port answers with outcomes in the core's words and the adapter translates the store's errors into them, so a store throws only when it fails on its side; the account a change acts on is the session's own, read by the store. The four use cases take the port first and import no `data/` or `server-only`, so L4 counts 7 fewer and L3 4 fewer; §3.2 says how.
- **Amended:** 2026-12-18, the first half of step 3 of the Accounts epic (#1834, #1884), within the same decisions: sign-up goes through Accounts' storage port, a `SignUpStore` in `domain/ports.ts` (make a guest account, remove an unfinished one, resend the confirmation link) that the adapter offers as `signUps`; Payload's refusal of a taken address becomes `address-taken` inside the adapter, and `signUpResident` and the public request guard import no `data/` or `server-only`, so L4 and L3 each count fewer; §3.2 says how.
- **Amended:** 2026-12-18, the second half of step 3 of the Accounts epic (#1834, #1886), within the same decisions: confirming an account from its link goes through Accounts' storage port, five more members of its `SignUpStore` (find the account a link waits to confirm, ask whether a link confirmed its account, set the password a resent link asks for, confirm, remember the link), with the first id to cross an Accounts port, `AccountId` in `domain/ids.ts`, the store's number until the ids step makes it the kernel's `ItemId`; Payload's refusals become `invalid-link` inside the adapter, and `verifyAccountFromLink` and `getVerificationLinkStatus` import no `data/` or `server-only`, so L4 and L3 each count fewer; §3.2 says how.
