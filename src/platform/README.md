# Platform

In the [architecture model](../../docs/architecture/decisions/0026-architecture-model.md) this folder
holds three groups: the Shared kernel (`lib/`), the Design system (`ui/`, `theme/`) and Platform
services (`payload/`, `richtext/`, `email/`, `turnstile/`, `analytics/`, `seo/`, `service/`).

Code every area uses: pure helpers (`lib/`), Payload setup, role checks and the media collection
(`payload/`), UI primitives (`ui/`), light and dark mode (`theme/`), rich text (`richtext/`), and
email, the robot check, the visit counter, SEO and the service wrapper (`email/`, `turnstile/`,
`analytics/`, `seo/`, `service/`). It imports no business area, so any area can depend on it.

The full list and the rules are in
[`docs/architecture/`](../../docs/architecture/README.md#business-areas).
