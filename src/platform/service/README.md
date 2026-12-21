---
name: 'Platform services'
type: platform-area
summary: 'email, robot check, analytics, metadata, runUseCase, background tasks, per-request memo.'
aliases:
  [
    'turnstile',
    'umami',
    'seo',
    'runUseCase',
    'nextBackgroundTasks',
    'after',
    'oncePerRequest',
    'requestMemo',
    'nextWebRequest',
  ]
relationships: []
---

# Platform services

The Platform services group of the [architecture model](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2, §1.6) beyond the Payload adapter kit and the Rich-text adapter: five small shared areas that talk to the outside or shape what a page says about itself: `email/` (SMTP), `turnstile/` (the robot check), `analytics/` (the visit counter), `seo/` (metadata and search-engine rules) and `service/` (the wrapper every use case and action runs in, and the adapters for work after the answer and for a read shared within a request). No CMS content; their settings are environment variables. Pure helpers are in the [Shared kernel](../lib/README.md). Read next: the [Payload adapter kit](../payload/README.md) for access and hooks, and [architecture](../../../docs/architecture/README.md) for where use cases and actions live.

## How the pieces link

- **Two entries in `service/`** (#1837): `@/platform/service` (`index.ts`) holds the framework-free helpers a use case may import (`runUseCase`, `runAction`, `logServerFailure`); `@/platform/service/next` (the folder `next/`, through its `index.ts`) holds the framework adapters of the core's ports (`nextBackgroundTasks`, `oncePerRequest`, `oncePerRequestByValue`, `nextWebRequest`), which only an area's entry files (`server.ts`, `actions.ts`) bind. Lint refuses the whole folder from every other layer of an area, `domain/`, `application/`, `data/`, `cms/` and `ui/`, its entry and each adapter's own file alike (L1, L3, L6, L7 and L10 in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2.2; `data/`, `cms/` and `ui/` since #1909), and the system map counts it too, so a use case takes the port and never the framework, and Next.js can't come back into `data/` through an adapter of our own. A new framework adapter goes in `next/` and is held by the same rule; a test keeps `index.ts` to its three helpers (`index.test.ts`).
- **Libraries doing real work:** Nodemailer through `@payloadcms/email-nodemailer`; Cloudflare Turnstile; self-hosted Umami; Next.js's metadata API.
- **The Background tasks adapter** (`service/next/nextBackgroundTasks.ts`, #1835) implements the kernel's Background tasks port (decision 0026 §3.2): Next's `after()` runs the work once the answer has gone out, through `runUseCase`, so a failure is logged under the task's name and never thrown. [Accounts](../../modules/accounts/README.md)' `server.ts` and `actions.ts` take it from `@/platform/service/next` and pass it to the use cases that send mail.
- **The Per-request memo adapter** (`service/next/requestMemo.ts`, #1858) implements the Per-request memo (decision 0026 §3.2, item 9): `oncePerRequest` wraps React's `cache` for a function of no argument or of plain values, and `oncePerRequestByValue` keys a function of one plain object of JSON values by its JSON with each object's fields sorted, so two equal questions share one read whatever order their fields were built in (#1948). Only an area's `server.ts` imports it, through `@/platform/service/next`, never a use case (lint, #1837); [Events](../../modules/events/README.md) is the first to.
- **The web request adapter** (`service/next/nextWebRequest.ts`, #1899) implements the kernel's web request port (decision 0026 §3.2, item 19): the headers are Next's `headers()`, and a cookie is read, set and cleared through Next's `cookies()`, every flag passed through as given, a clear being Next's own delete in the scope given. [Accounts](../../modules/accounts/README.md)' `server.ts` and `actions.ts` bind their adapter to it. `next/testing/nextRequestScope.ts` runs a test inside a real Next.js request scope and reads back the `Set-Cookie` headers Next would send, exactly, for this adapter's contract run and for Accounts' cookie comparison.
- **Who uses them:** [Contact forms](../../modules/contact/README.md) and [Accounts](../../modules/accounts/README.md) use the robot check; every business area's use cases use `runUseCase` and `runAction`; the public layout mounts the counter (`src/app/(frontend)/layout.tsx`); pages and `generateMeta` use `seo/`.

## Behaviors and events

- **`emailAdapterFromEnv`** builds SMTP from `SMTP_*`; with no host or a bad setting (address, port, half a login) it logs and emails go to the log; with a login it insists on STARTTLS (`email/emailAdapter.ts`, decision 0004).
- **`payloadEmailSender`** implements the kernel's email sender port with Payload's `sendEmail`, so it uses whatever `emailAdapterFromEnv` configured; it passes each email through unchanged and lets a failure reach the caller (`email/payloadEmailSender.ts`, #1808).
- **The visit counter** loads the Umami script from the public layout after the page, never in the admin or a draft preview, only when `NEXT_PUBLIC_UMAMI_WEBSITE_ID` is set (fixed at build) and the site has a real domain; it counts the site's own hostnames only, sets no cookies, honors Do Not Track and sends no query string, since reset and verification tokens travel there. The script comes from `stats.<domain>` (`analytics/umami.ts`, `analytics/UmamiScript.tsx`, #950).
- **Search engines:** account and token pages use `NOT_INDEXED`, and a page whose address holds a token also sends no referrer (`seo/notIndexed.ts`, `seo/privateAddress.ts`, #280). `mergeOpenGraph` fills site defaults; the share image is the `og` size, else the upload, else a default photo (`seo/mergeOpenGraph.ts`, `seo/generateMeta.ts`).

## Shared pieces it uses

- `src/platform/lib` (`humanCheck`, `getURL`, `escapeMarkup`) and Payload's types; the SEO tab fields come from `seoTab` in the [Payload adapter kit](../payload/README.md).

## Rules and the tests that protect them

- **The robot check fails closed.** It is off until both Turnstile keys are set; any error refuses; action and hostname are checked (extra accepted hostnames come from `TURNSTILE_ALLOWED_HOSTNAMES`); no IP is sent; the widget appears only when Cloudflare asks (`interaction-only`) and a token is single use, so `useRobotCheck` renews it after each attempt (`turnstile/turnstileVerifier.ts`, `turnstile/useRobotCheck.client.ts`, decision 0003; `turnstile/turnstileVerifier.test.ts`).
- **Likely-human clicks** (#975): one listener sends the Umami event `likely-human-click` for a click the browser made for a person (`isTrusted`) on a button or a link to another site, once per element per visit; same-site, `mailto:` and `tel:` links, disabled buttons, scripted clicks, automated browsers and Do Not Track send nothing. It holds no cookie or identifier, only the label (60 characters) or the other site's host (`analytics/likelyHumanClicks.ts`; `analytics/likelyHumanClicks.test.ts`, `analytics/LikelyHumanClicks.client.test.tsx`).
- **The counter is cookie-free and off in the admin** (`analytics/umami.test.ts`, `analytics/UmamiScript.test.tsx`, `src/app/nextConfigEnv.test.ts`).
- **A tab title shows the site name once:** the title is the SEO title, else the document's own, else the site name set as the whole title, since the layout's template adds the name after any other (`seo/generateMeta.ts`, `seo/siteName.ts`, #1011; `seo/generateMeta.test.ts`). Defaults call Sprecher East an unofficial site, never an association (`seo/organizationJsonLd.ts`, #1010).
- **A failure never logs personal data:** `runUseCase` catches, logs only the error's class name and returns the fallback; `runAction` turns a throw into a failure code and logs it only for `server-error` (`service/runUseCase.ts`, #521; `service/runUseCase.test.ts`, `seo/privateAddress.test.ts`).
- **Work after the answer waits for it and never throws:** the Background tasks adapter runs nothing until Next's `after()` does, and a failure logs only the task's name and the error's class (`service/next/nextBackgroundTasks.ts`, #1835; `service/next/nextBackgroundTasks.test.ts`).
- **A request's headers and cookies reach the store as Next.js has them:** the web request adapter passes the kernel's contract in a real request scope, every cookie flag exact (`service/next/nextWebRequest.ts`, #1899; `service/next/nextWebRequest.test.ts`).

- **A read is shared within a request and a failure is not hidden:** two callers asking the same question get one read, whatever the order of its fields; a different question reads again and never gets another's answer; a new request reads again; and a failed read rejects for each asker (`service/next/requestMemo.ts`, #1858, #1948; `service/next/requestMemo.test.ts`, with Events' `testing/composition.test.ts`).
- **A query by value holds only JSON:** the compiler refuses a `Date`, a `Map`, a `bigint`, a function or an empty slot in a list, which JSON would change; a query's type is a type alias, because an `interface` has no index signature and never matches. A value a cast slips past the compiler, a symbol or hidden field, a list with fields of its own, a loop or nesting past 32 levels throws a `TypeError` that names no value, before anything is read. The throw is synchronous, not a rejected promise, so a caller that should fail softly awaits the call inside an `async` function. JSON writes `-0` as `0`, the same number to `===`, so the two share one read and the function is handed `0` (`service/next/requestMemo.ts`, #1948; `service/next/requestMemo.test.ts`).

## Boundaries

- **The core gets only the framework-free entry:** a `domain/` or `application/` file that imports `@/platform/service/next`, or any file in that folder, fails lint (L1, L3; `scripts/architecture/lint-ported.test.mjs`, `scripts/architecture/matchers.test.mjs`, #1837).
- **May rely on:** the [Shared kernel](../lib/README.md), and the outside service each folder wraps. Only `email/` among these folders imports Payload packages, and lint enforces it (G8 in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2.1).
- **Must not rely on:** any business area or the app shell (lint enforces it, G3); business areas import these through `src/platform/`.
- **To remove** (planned, 0026 §3.1, items by number): `seo/generateMeta.ts` importing the generated types (not allowed by G9) and typed by the stored documents, planned to take our own metadata input type (27); it now reads `documentHref` from the [Shared kernel](../lib/README.md), not the [Payload adapter kit](../payload/README.md) (#1860). The background tasks adapter (#1835), the per-request memo adapter (#1858), the web request adapter (#1899) and the email sender port's adapter (`email/payloadEmailSender.ts`, #1808) arrived.

## Decisions

[0003](../../../docs/architecture/decisions/0003-turnstile-robot-check.md), [0004](../../../docs/architecture/decisions/0004-email-through-smtp.md), [0016](../../../docs/architecture/decisions/0016-one-service-helper-no-pass-through-use-cases.md).

## Known gaps

None known.
