---
name: 'Email verification'
type: module
summary: 'email confirmation links, retention.'
aliases: ['email confirmation']
relationships: []
---

# Email verification

Checks that an email address belongs to whoever typed it, by a link sent to it. Contact forms asks for a
confirmation; this business area sends the link, follows it and keeps the result. It is not an
account system and holds no messages. Sign-up does not use it: an account is verified by Payload's own
verify, in [Accounts](../accounts/README.md). In the CMS: the `email-confirmations` collection, whose token hash and send counters only the server writes; the hourly retention job is in the [jobs reference](../../../docs/reference/jobs.md) (build it with `npm run docs:generate`). Fields, access and the confirm endpoint:
[email-confirmations content type](../../../docs/reference/content-types/email-confirmations.md); the
page's URL: [screens](../../../docs/reference/routes.md).

## How the pieces link

- A click finds its record again by the token's hash. The storage port (`ConfirmationStore` in `domain/ports.ts`) finds a record by its address or its link's token, keeps a new link (a first record with `startWithLink`, or `replaceLink` on the one there is), confirms it, and does retention's reads and deletes (`deleteUnconfirmedLastSentBefore`, `listConfirmedBefore`, `deleteStillConfirmedBefore`), each delete re-checking its condition as the rows go. The Payload store (`data/confirmationStore.ts`) makes each token (`data/linkToken.ts`), keeps only its hash and hands the token back once, for the email; it is held with the in-memory fake to one contract suite (`testing/confirmationStoreContract.ts`).
- `cms.ts` is Payload's composition root: `createEmailVerification` builds the flows port (`ConfirmationFlows` in `domain/ports.ts`: follow a link, ask for a link, say whether an address is confirmed, delete what retention no longer keeps) for each request, and returns the collection with its confirm endpoint, the confirmer and the retention task. Those three only read their input, call one flow and answer. Each flow is a use case (`application/confirmEmailFromLink.ts`, `application/requestConfirmation.ts`, `application/isAddressConfirmed.ts`, `application/deleteExpiredConfirmations.ts`), which `cms.ts` binds to the store on the request (`data/adapter.ts`'s `confirmationsFor(req)`), the Email sender `payload.config.ts` hands it (`emailSenderFor`), the listeners and keepers in that request, the clock and Payload's log. The robot check's default, Turnstile, is chosen there, and so are the counters, one per process: Confirm tries, and links sent per connection and site-wide.
- Other business areas never import this one. They call the service shaped by `src/platform/payload/emailConfirmer.ts`; `src/payload.config.ts` calls `createEmailVerification` once and hands the parts over, with the Email sender on Payload's transport (`payloadEmailSender`), the `onConfirmed` listeners ([Contact forms](../contact/README.md)' `markSubmissionsConfirmed`, which sends the held emails and marks messages confirmed) and the retention `keepers` (Contact forms' `keepSendersWithMessages`, [Accounts](../accounts/README.md)' `keepAccountEmails`), decision 0008. The contract and the shared retention and error helpers are in the [Payload adapter kit](../../platform/payload/README.md).
- Retention periods are in `src/platform/lib/retention.ts` (shared with Contact forms); the link's lifetime is `CONFIRMATION_LINK_LIFETIME_MS` in `src/platform/lib/linkLifetimes.ts`, used by `domain/limits.ts` and by the email's wording (`domain/emails.ts`).
- The per-address window (`sendCount`, `sendWindowStart`) and `tokenHash` are hidden and written only by the server (`cms/emailConfirmations.ts`, `domain/rules.ts`).
- `/confirm-email` (`src/app/(frontend)/confirm-email/page.tsx`) joins this business area's button with [Accounts](../accounts/README.md)' `AccountOffer`, shown after confirming.

## Behaviors and events

- **Asking:** the record is saved before the email goes out, and a new link replaces the old one, so only the newest works. An address already confirmed gets no new link; something that isn't one address gets nothing; Payload's email check is stricter than the site's, so an address it refuses gets no record and no link, and the asking message stays unconfirmed. The per-connection limit keys on the client IP the confirmer reads from the asking request and hands over (`from.clientIp`); the use case never reads a request (`application/requestConfirmation.ts`, `cms/emailConfirmer.ts`, `cms/emailConfirmations.ts`).
- **Opening the link changes nothing:** the page only reads where the link stands and hides the Confirm button for a used, expired or unknown link, because mail scanners open links and some run scripts (`application/getConfirmationLinkStatus.ts`, `ui/ConfirmEmail.client.tsx`, #391).
- **Clicking Confirm** posts the token with the robot check (Turnstile, decision 0003), confirms in one conditional write, runs every listener, then sends the welcome email; a later click answers `already-confirmed`. The endpoint hands the click to the flow and maps its answer to a response; the use case checks the tries limit, then the robot check, and only then reads the link's token from the request's body (`cms/confirmEndpoint.ts`, `application/confirmEmailFromLink.ts`, `domain/rules.ts`, #303).
- **Failures stop nothing:** a failing listener or welcome is logged and the rest goes on. `welcomeSentAt` is set by the same conditional write that confirms, before the send, so the welcome goes at most once and is never retried (the store's `confirmOnce`, `data/confirmationStore.ts`).
- **The service never throws:** an unknown state counts as unconfirmed and a failure is logged, so the message or sign-up that asked is never lost; it runs in its own transaction, so a failure can't roll back the caller's (`cms/emailConfirmer.ts`, `cms/ownTransaction.ts`).
- **Retention** runs hourly; its periods are under Rules. The task (`cms/retention.ts`) calls the use case (`application/deleteExpiredConfirmations.ts`), which deletes the expired unconfirmed records, lists the confirmed candidates, asks every keeper, and deletes the ones no keeper needs. A failing keeper stops the run before anything confirmed is deleted, and each delete re-checks its conditions in the store (`data/confirmationStore.ts`), so a fresh link or confirmation in between survives.
- **Logs** carry only the kind of failure, never an address; the retention log has counts only (`cms/logFailure.ts`, `cms/retention.ts`).

## Shared pieces it uses

- `SlidingWindowCounter`, `parseEmailAddress`, `parseClientIp`, `toEmailHtml`, retention cutoffs (`src/platform/lib/`); the robot check (`src/platform/lib/humanCheck`, `src/platform/turnstile/`); the jobs schedule (`src/platform/payload/retentionJobs.ts`); `PageHeader`, `Section` on the page.

## Rules and the tests that protect them

- **Only the hash of a link's token is kept.** Tokens are 32 random bytes (43 characters), so a leaked database cannot be replayed (`data/linkToken.ts`, `data/confirmationStore.ts`; `data/linkToken.test.ts`, `data/confirmationStore.payload.test.ts`).
- **A link is sent only within three limits:** 5 an hour per connection, 3 a day per address, 30 an hour site-wide. Over any, nothing is sent, the person's answer is the same and the reason goes to the log. Counters are in memory (one process), and with no client IP only the site-wide one applies (`domain/limits.ts`, `domain/rules.ts`, `application/requestConfirmation.ts`; `application/requestConfirmation.test.ts`, `domain/rules.test.ts`, `testing/cmsBinding.test.ts`).
- **With the robot check on, nothing confirms without a passing one:** the Confirm click is refused with a 400 and a log line (the reason, never the token) before the token is read; the check runs only while the verifier is enabled (`application/confirmEmailFromLink.ts`, `cms/confirmEndpoint.ts`; `application/confirmEmailFromLink.test.ts`, `cms/confirmEndpoint.test.ts`, `testing/cmsBinding.test.ts`).
- **A link is good for 24 hours,** this business area's links only (the sign-up link of [Accounts](../accounts/README.md) is Payload's own verify, with its own rule). Confirm clicks are limited to 20 an hour per connection, then a 429, checked before the robot check and before the token is read (`application/confirmEmailFromLink.ts`, `cms/confirmEndpoint.ts`; `application/confirmEmailFromLink.test.ts`, `cms/confirmEndpoint.test.ts`, `testing/cmsBinding.test.ts`).
- **Retention keeps what is still needed:** an unconfirmed address goes 48 hours after its last link; a confirmed one 12 months after confirmation, unless a keeper (a kept message, an account) still needs it. A failing keeper stops the run before a confirmed delete; a fresh link or confirmation between the read and the delete survives, uncounted; the log has counts only (`application/deleteExpiredConfirmations.ts`, `data/confirmationStore.ts`, `cms/retention.ts`; `application/deleteExpiredConfirmations.test.ts`, the contract `testing/confirmationStoreContract.ts` and `data/confirmationStore.payload.test.ts`, `cms/retention.test.ts`, `testing/cmsBinding.test.ts`).
- **A link confirms once:** of two clicks at once, one confirms and welcomes, the other answers `already-confirmed`, because confirming is one conditional write; an id the store never gave confirms nothing (`data/confirmationStore.ts`; the contract `testing/confirmationStoreContract.ts`, run on the fake and on Payload in `data/confirmationStore.payload.test.ts`; `application/confirmEmailFromLink.test.ts`).
- **Tests of the behaviors above:** asking and addresses `application/requestConfirmation.test.ts`, `application/isAddressConfirmed.test.ts`, on the in-memory store and the kernel's recording email sender; opening the link `application/getConfirmationLinkStatus.test.ts`, `ui/ConfirmEmail.client.test.tsx`; following it `application/confirmEmailFromLink.test.ts`, on the in-memory store and the kernel's recording email sender; the service `cms/emailConfirmer.test.ts`, `cms/ownTransaction.test.ts`; retention `application/deleteExpiredConfirmations.test.ts`, on the in-memory store; the endpoint, the confirmer and the retention task on a fake of the flows port (`testing/fakeConfirmationFlows.ts`) in their own tests, and as `cms.ts` binds them in `testing/cmsBinding.test.ts`; email text and link `domain/emails.test.ts`; Contact forms gets the confirmer and its listener `src/payload.config.confirmation.test.ts`.

## Boundaries

- Entries: `index.ts` (types, pure rules), `server.ts` (page component, status use case bound to the Payload adapter), `cms.ts` (`createEmailVerification`: the collection, the confirmer and the retention task, bound to the flows port, and the use cases bound to the adapter; never server-only, so `data/adapter.ts` and the store it loads carry no guard, and the page's store imports the Payload config only when first used). It imports no other business area; lint enforces it.
- **May rely on:** its own layers; the shared kernel, the design system and platform services; another business area only through the app shell, never by import. The model is in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) (the area, §1.3; the layers, §1.4 and §2.2).
- **Must not rely on:** another business area's code, Payload outside `data/` and `cms/`, or Next.js and React in the core (domain, application and shared kernel). Which of these lint enforces today is marked in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2 (E enforced, B enforced with a baseline, P partly, N new); the rest is planned.
- **Nothing left to remove:** the endpoint, the confirmer and the retention task call only the flows port (`ConfirmationFlows`); every flow is a use case on the storage port (`ConfirmationStore`) and, for the emails, the kernel's Email sender port; no `cms/` file calls a Payload operation, and the scan finds nothing in this area ([#1885](https://github.com/SprecherEast/sprecher-east-neighborhood-website/issues/1885)).

## Decisions

[0003](../../../docs/architecture/decisions/0003-turnstile-robot-check.md), [0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0010](../../../docs/architecture/decisions/0010-contact-data-retention.md).

## Known gaps

None known.
