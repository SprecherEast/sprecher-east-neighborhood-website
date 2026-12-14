# Decision 0026: Email verification

This file is the part of [decision 0026](../0026-architecture-model.md) for Email verification: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/verification`
- **Epic:** #1885

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-12, step 1 of the Email verification epic (#1885, #1887), within the same decisions: its storage port is built (`ConfirmationStore`, one read for now) with a Payload store and a fake held to one contract suite, bound in `server.ts`; the confirm page's use case no longer imports `server-only` or `data/`, so L3 and L4 count 1 fewer each, and lint holds the area with no baseline entry.
- **Amended:** 2026-12-13, step 2 of the Email verification epic (#1885, #1889), within the same decisions and the owner's decision of 2026-12-12 on #1809: the confirm endpoint, the confirmer and the retention task call only a flows port in the area's own words (`ConfirmationFlows`), which `cms.ts` binds for each request through `createEmailVerification`, the one export `payload.config.ts` calls. The flows stay in `cms/` behind the port for this step, so no rule and no count changes; the later steps move one flow each into `application/` without touching those three again.
- **Amended:** 2026-12-14, step 3 of the Email verification epic (#1885, #1892), within the same decisions and the owner's decision of 2026-12-12 on #1809: following a confirmation link is a use case (`application/confirmEmailFromLink.ts`) on the storage port, which gains its one write (`confirmOnce`, the conditional confirm), and on the kernel's Email sender port for the welcome email. `cms.ts` binds it for each request to `data/adapter.ts` (now loaded by both entries, so it carries no `server-only`) and to the sender `payload.config.ts` passes; the flow and its store helpers leave `cms/`.
- **Amended:** 2026-12-14, step 4 of the Email verification epic (#1885, #1894), within the same decisions and the owner's decision of 2026-12-12 on #1809: asking for a confirmation link and the confirmed check are use cases (`application/requestConfirmation.ts`, `application/isAddressConfirmed.ts`) on the storage port, which gains `findByAddress`, `startWithLink` and `replaceLink` (the store makes the link's token in `data/linkToken.ts`, keeps only its hash and hands the token back once), and on the kernel's Email sender port for the confirmation email. `cms.ts` makes the two send counters once and binds both flows for each request, passing the confirmer's client IP through; the flow, its token file and its store helpers leave `cms/`, which keeps only retention.
- **Amended:** 2026-12-14, step 5 of the Email verification epic (#1885, #1897), within the same decisions: retention is a use case (`application/deleteExpiredConfirmations.ts`) on the storage port, which gains `deleteUnconfirmedLastSentBefore`, `listConfirmedBefore` and `deleteStillConfirmedBefore` (each delete re-checks its condition in one statement), with contract cases for the 48-hour rule read from the last link's send time; `cms.ts` binds it to the request's store, the keepers on that request and the clock. `cms/store.ts` and the `ConfirmationRecord` type are gone, so no `cms/` file calls a Payload operation and the area's part of items 12 and 18 of the record's §3.1 is done.
