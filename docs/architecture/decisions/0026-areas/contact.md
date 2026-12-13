# Decision 0026: Contact forms

This file is the part of [decision 0026](../0026-architecture-model.md) for Contact forms: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/contact`
- **Epic:** #1807

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-13, step 1 of #1807 (#1771), within the same decisions: Contact forms has its own form types (`domain/form.ts`), mapped from the form builder in `data/formBlock.ts` and bound in `server.ts`, so its screens import no Payload, plugin or Lexical type; the record's context map row and §3.1 item 16 say so.
- **Amended:** 2026-12-13, step 2 of #1807 (#1808), within the same decisions: the shared kernel's email sender port exists (`src/platform/lib/emailSender.ts`), with its Payload adapter `payloadEmailSender` bound in `payload.config.ts`; Contact forms' thank-you hook sends through it, and the record's §3.2 Email sender row names the adapter. The held emails keep their from, reply-to, cc and bcc, which this port can't carry, so #1882 gives them a port of their own.
- **Amended:** 2026-12-13, step 3 of #1807, first part (#1881), on the owner's decision of 2026-12-12 recorded on #1809: a hook knows only the area's flows port (`ContactFlows` in `domain/ports.ts`), and `cms.ts`, Payload's composition root, binds it to `data/adapter.ts` for each request; lint lets `cms.ts`, never `cms/`, import `application/` and `data/adapter.ts`, L12 covers `cms.ts`, and the `data/` files it loads drop the `server-only` guard. `cms/guardFormEmails.ts` reads the form's email settings through it, and one contract suite runs on the fake and on Payload. The record's §1.4 `cms.ts` row, rules L7, L8 and L12, the Contact forms storage row and a §3.2 paragraph say so.
- **Amended:** 2026-12-13, step 3 of #1807, second part (#1882), within the same decisions: holding a message's emails and releasing them on the sender's click are use cases (`application/`: `recordSender`, `holdFormEmails`, `confirmSender`) behind the area's `SubmissionStore` and a second small port, `FormEmailSender`, both implemented in `data/submissions.ts` and bound by `cms.ts` for each request; the hooks in `cms/senderEmail.ts` and `cms/heldEmails.ts` run no Payload operation. Held emails have their own type (`HeldEmail`) because they keep their from, reply-to, cc and bcc, which the kernel's email sender can't carry, so the map now counts the area's own email sends under its storage ports, not the shared email sender (`scripts/architecture/ports.mjs`). The contract suite covers the held emails, the release and the confirmation on the fake and on Payload. Only `cms/retention.ts` is left for #1883.
