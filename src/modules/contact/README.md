---
name: 'Contact forms'
type: module
summary: 'form checks, held emails, retention.'
aliases: ['forms', 'form submissions']
relationships: [{ 'type': 'depends-on', 'target': 'src/modules/verification/README.md' }]
---

# Contact forms

What happens when a neighbor sends a form on the site: the checks it passes, why its emails wait for the sender to confirm their address, who gets which email, and when messages are deleted. The forms and submissions are the form-builder plugin's; this business area adds the hooks. The confirmation link itself belongs to the [Email verification](../verification/README.md). Fields, access and hook names: [forms](../../../docs/reference/content-types/forms.md) (build it with `npm run docs:generate`) and [form submissions](../../../docs/reference/content-types/form-submissions.md).

## Screens

| Screen     | Route        | Data comes from                                                                                                                                               |
| ---------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Form block | any CMS page | the `formBlock` block's `form` relation and optional intro, mapped to `ContactFormBlock` (`cms/formBlock.ts`, `data/formBlock.ts`, `ui/FormBlock.client.tsx`) |

## How the pieces link

- **In the CMS:** the `forms` and `form-submissions` collections and the `formBlock` block (a page-builder block that points at a form); the form builder plugin (`@payloadcms/plugin-form-builder`) does the real work and this business area adds the hooks. Not in the CMS: the limits and the confirm step.
- **[Email verification](../verification/README.md):** `src/payload.config.ts` hands this business area the confirmer and takes out the `markSubmissionsConfirmed` listener (`onConfirmed`) and the `keepSendersWithMessages` keeper; both business areas take their periods from `src/platform/lib/retention.ts`.
- **Our own form types** (`domain/form.ts`, #1771): the screens draw a `ContactForm` (its fields, the submit label and the confirmation: a message, a redirect or none) and send a `ContactSubmission`; no form-builder or Lexical type reaches `domain/` or `ui/`. The one translator is `data/formBlock.ts`, bound as `contactAdapter` (`data/adapter.ts`, typed by `ContactAdapter` in `domain/ports.ts`); `server.ts` exports it as `toContactFormBlock`, and the app shell maps each page block with it before drawing `FormBlock` (`src/app/(frontend)/[slug]/pageBlocks.tsx`). It keeps only what the site reads, never the form's email settings, drops field kinds the site doesn't draw (radio, date, upload), and gives a field with no label its name. A block whose form isn't loaded draws nothing.
- **How a hook reaches the core** (decision 0026 §3.2, the owner's decision of 2026-12-12 on #1809, #1881, #1882, #1883): a hook, the retention task and the keeper know only `ContactFlows` in `domain/ports.ts` and ask for the flows of their own request (`ContactFlowsFor`, `cms/flows.ts`), so reads and writes stay in its transaction. `cms.ts` binds them to the use cases in `application/` (`contactFlows`: `recordSender`, `holdFormEmails`, `confirmSender`, `deleteExpiredSubmissions`) on the adapter's `SubmissionStore` and `FormEmailSender` for that request (`data/submissions.ts`, `data/forms.ts`, `data/retention.ts`), with the email cap and the CMS's log; `payload.config.ts` passes only the confirmer and the email sender, and takes the task and the keeper already bound. Held emails have their own type (`HeldEmail`, `domain/heldEmail.ts`) and their own sender port, because they go out with their own from, reply-to, cc and bcc, which the kernel's email sender can't carry. The hook and use-case tests use the in-memory fake (`testing/inMemoryContact.ts`); one contract suite runs on the fake and on Payload (`testing/contactContract.ts` and its retention cases in `testing/retentionContract.ts`, `testing/inMemoryContact.test.ts`, `data/forms.test.ts`), and `data/submissions.test.ts` and `data/retention.test.ts` check what only the Payload adapter promises (which reads skip access, the sender's headers, the one-statement delete).
- `guardFormEmails` asks the flows for the form's email settings and fields, and matches each formatted email to its own setting by position (`cms/guardFormEmails.ts`); a form that is gone sends nothing.
- A form field's `width` of 50 or less shares a row from 640 px, otherwise it is full width (`toFieldWidth` in `domain/form.ts`).

## Behaviors and events

- **A submission runs cheapest check first** (`cms/formBuilder.ts`): size, rate limit, robot check, sender lookup, the plugin's email step (`guardFormEmails`), then `requestSenderConfirmation` and `acknowledgeConfirmedSender`. The plugin's email step runs right after the save, before our two after-save hooks (`@payloadcms/plugin-form-builder`).
- **Emails wait for the sender.** `guardFormEmails` leaves the form builder's emails in the request context; `requestSenderConfirmation` stores them in `heldEmails` (`holdFormEmails`); when the link is clicked Email verification calls `markSubmissionsConfirmed`, which sends them (`confirmSender`) (`cms/heldEmails.ts`, `cms/senderEmail.ts`, `application/`).
- **A sender confirmed before** gets a fixed "we received your message" email; a first-time sender gets the Email verification welcome email after the click, so nobody gets both; it counts toward the per-address limit and the hourly email cap, and a failed send is logged, never thrown. It sends through the kernel's email sender port, which `src/payload.config.ts` binds to Payload's configured transport and hands in through `createFormBuilderOptions` (`src/platform/email/payloadEmailSender.ts`, #1808); its tests use the recording fake (`cms/acknowledgeSender.ts`).
- **Retention runs hourly** (`cms/retention.ts`, `application/deleteExpiredSubmissions.ts`, `domain/retention.ts`, `data/retention.ts`): see the rule below; the job is in the [jobs reference](../../../docs/reference/jobs.md).
- **Access:** forms are public to read, the `emails` setting stays staff-only; anyone may create a submission, only admins read, change or delete one (`cms/formBuilder.ts`).
- **The page never shows the server's message:** it maps the status to a fixed text, and a form that asks for an email adds the same "check your email" note for every sender (`ui/submitErrorMessage.ts`, `ui/confirmEmailNote.ts`).

## Shared pieces it uses

- `Form`, `Field`, `Button`, `Card` from `src/platform/ui/`; the robot check from `src/platform/turnstile/` and `src/platform/lib/humanCheck.ts`; `src/platform/lib/retention.ts`; the confirmer types in `src/platform/payload/emailConfirmer.ts`; the email sender port in `src/platform/lib/emailSender.ts` and its Payload adapter in `src/platform/email/`.
- Where it meets [Email verification](../verification/README.md) (decision 0008): `src/payload.config.ts` passes the confirmer in and the listener and keeper out; the confirmer's contract, and the shared retention periods are in the [Payload adapter kit](../../platform/payload/README.md).

## Rules and the tests that protect them

- **Size:** over 50 rows, or a name, value or total over its limit, is refused with 413; rows that are not text, number or true/false get 400. Staff are held to it too (`cms/limitSubmissionSize.ts`, `domain/submissionSize.ts`; `domain/submissionSize.test.ts`).
- **Rate:** 5 submissions an hour per connection, then 429, counted in memory (one process); with no known IP it does not apply. Emails also pass a site-wide cap of 30 an hour; past it they are dropped, the submission is kept and one warning an hour is logged. One address gets at most 3 form emails (the confirmation request or the thank-you) in a sliding 24 hours, checked before the site-wide cap; past that only that email is skipped (held emails wait for an earlier link), the submission and the answer are unchanged, and one warning per address and window is logged without the address. Aliases of one inbox (`name+tag@`) share the count, while each email still goes to the address as typed. The count is in memory, keyed by a SHA-256 of the address as stored without its `+tag`, for the 10,000 most recent addresses (#1663) (`cms/rateLimits.ts`, `domain/rateLimits.ts`; `cms/rateLimits.test.ts`, `cms/acknowledgeSender.test.ts`).
- **Robot check:** a missing or wrong token is refused with 400 and only the log says why. It is off while Turnstile keys are unset (a production deploy refuses to go out without them unless `ALLOW_NO_ROBOT_CHECK` is set). Admins and editors skip the rate limit and the robot check, not the size check (`cms/verifyHumanSubmission.ts`; `cms/verifyHumanSubmission.test.ts`).
- **Only staff-chosen recipients get mail:** an email whose to, cc or bcc comes from the submission is dropped, so is one with no matching setting; a Reply-To is kept only as one plain address, and a From built from submitted data is blanked (`domain/formEmails.ts`; `domain/formEmails.test.ts`, `cms/deliveryToRecipient.test.ts`).
- **A message reaches the team only after its sender confirms:** unconfirmed is held; confirmed before, or a form with no email field, is sent at once; a form that asks for an email but got no valid one sends nothing. Each sent email ends with a "Sender's email: confirmed." line, held emails are cleared before sending, so a repeated click sends nothing twice and one failure stops no other; they keep their from, reply-to, cc and bcc (`domain/senderEmail.ts` `toEmailDelivery`, `domain/heldEmail.ts`, `application/confirmSender.ts`; `domain/senderEmail.test.ts`, `application/confirmSender.test.ts`, `cms/senderEmail.test.ts`, `cms/deliveryToRecipient.test.ts`, `testing/contactContract.ts`).
- **The sender's fields cannot be forged:** `senderEmail` is the first plain address in the form, read with the visitor's own access (`recordSender`, `data/forms.ts`), `emailConfirmed` is the confirmer's answer; both are overwritten on every create and `heldEmails` is cleared (`cms/senderEmail.ts`; `cms/senderEmail.test.ts`, `data/submissions.test.ts`).
- **Retention:** never a message on hold (`retentionHold` cannot be set on create and needs a reason, `cms/retentionHold.ts`). A message waiting for a click goes 48 hours after it was sent; any other 12 months after its sender's last message, or after it was sent when it has no address. The delete re-checks hold and confirmation, so a hold or a click meanwhile keeps the message; a kept message also keeps its confirmed address (`keepSendersWithMessages`) (`domain/retention.test.ts`, `application/deleteExpiredSubmissions.test.ts`, `cms/retention.test.ts`, `testing/retentionContract.ts`).
- The order and the fields the hooks add: `cms/formBuilder.test.ts`; the translation of every field kind, the confirmation and an unloaded form: `data/formBlock.test.ts`; the form's fields, errors and note: `ui/FormBlock.client.test.tsx`, `ui/formSchema.test.ts`; the real confirmer and listener: `src/payload.config.confirmation.test.ts`.

## Boundaries

- Entry files: `cms.ts` (block, plugin options, listener, retention task and keeper, each bound to `data/adapter.ts`; neither it nor the `data/` files it loads are server-only, because the Payload command line loads it) and `server.ts` (`FormBlock` and `toContactFormBlock`, bound to `data/adapter.ts`). It imports no other business area; lint enforces it.
- **May rely on:** its own layers; the shared kernel, the design system and platform services; another business area only through the app shell, never by import. The model is in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (the area, §1.3; the layers, §1.4 and §2.2).
- **Must not rely on:** another business area's code, Payload outside `data/` and `cms/`, or Next.js and React in the core (domain, application and shared kernel). Which of these lint enforces today is marked in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2 (E enforced, B enforced with a baseline, P partly, N new); the rest is planned.
- **Done** ([0026](../../../docs/architecture/decisions/0026-architecture-model.md) §3.1, items by number): item 16, the form-builder plugin and Lexical types in the screens (#1771); item 18, Payload request code in hooks: the form's email settings (#1881), the held emails, their release and the sender's address (#1882) and retention (#1883) are use cases behind the storage ports, reached through `ContactFlows`, and the thank-you sends through the email sender port (#1808). The scan finds no break left in this area; lint holds it to the ported-area rules once it is added to them (a later step of #1807). Its `data/` holds the form translator and the hooks' storage and sender.

## Decisions

[0004](../../../docs/architecture/decisions/0004-email-through-smtp.md), [0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0010](../../../docs/architecture/decisions/0010-contact-data-retention.md).

## Known gaps

None.
