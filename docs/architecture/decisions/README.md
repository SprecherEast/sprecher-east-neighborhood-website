# Decision records

Short notes on decisions that shape the code, so they aren't argued again without new information.
Each record says what was decided, why, and what it costs. To change a decision, add a new record
that supersedes the old one; don't edit history.

| #                                                            | Decision                                                            | Date       | Status                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------- | ---------- | ------------------------------------------------ |
| [0001](0001-modular-monolith.md)                             | Organize code as a modular monolith by business area                | 2026-10-19 | Accepted                                         |
| [0002](0002-no-repository-layer.md)                          | No repository layer over Payload                                    | 2026-10-19 | Superseded in part by 0026                       |
| [0003](0003-turnstile-robot-check.md)                        | Cloudflare Turnstile for public forms, failing closed               | 2026-10-19 | Accepted                                         |
| [0004](0004-email-through-smtp.md)                           | Email through Mailgun SMTP; never to addresses visitors type        | 2026-10-19 | Accepted                                         |
| [0005](0005-paging-with-real-links.md)                       | "Load more" is a real link, with offset paging for now              | 2026-10-19 | Accepted; offset superseded by 0014              |
| [0006](0006-clean-layers-and-pluggable-themes.md)            | Clean layers inside each module, and pluggable themes               | 2026-10-20 | Accepted; point 5 superseded by 0012             |
| [0007](0007-email-confirmation.md)                           | People confirm their email with a link; an account is optional      | 2026-10-21 | Accepted                                         |
| [0008](0008-compose-modules-at-the-app-level.md)             | Modules don't import each other; the app composes them              | 2026-10-21 | Accepted                                         |
| [0009](0009-email-confirmation-token.md)                     | Confirmation links use our own hashed token, not `auth.verify`      | 2026-10-22 | Accepted                                         |
| [0010](0010-contact-data-retention.md)                       | Contact data is deleted on a schedule by Payload's jobs queue       | 2026-10-24 | Accepted                                         |
| [0011](0011-scheduled-publishing-runner.md)                  | Scheduled publishing runs in the app; pages refresh in 10 min       | 2026-10-24 | Accepted                                         |
| [0012](0012-runtime-themes.md)                               | Themes switch at runtime, on two axes: mode and theme               | 2026-10-25 | Accepted                                         |
| [0013](0013-cms-content-through-mappers.md)                  | Blocks and heroes take plain props, mapped from the CMS             | 2026-10-26 | Accepted                                         |
| [0014](0014-cursor-paging-for-load-more.md)                  | "Load more" asks for what comes after the last item                 | 2026-10-27 | Accepted                                         |
| [0015](0015-event-filters-as-pages.md)                       | Each event category filter is a cached page of its own              | 2026-10-27 | Accepted                                         |
| [0016](0016-one-service-helper-no-pass-through-use-cases.md) | One service helper; no use case for a plain read                    | 2026-10-31 | Accepted; stands under 0026                      |
| [0017](0017-one-message-catalog.md)                          | One message catalog in code; durations come from the settings       | 2026-11-01 | Accepted                                         |
| [0018](0018-charts-behind-our-own-port.md)                   | Charts behind our own port; HTML for square grids, visx for SVG     | 2026-11-04 | Accepted                                         |
| [0019](0019-knowledge-layer.md)                              | Short notes and generated reference, kept in sync by CI             | 2026-11-06 | Accepted; §2.1 and §3 superseded in part by 0022 |
| [0020](0020-social-sign-in.md)                               | Google sign-in through our routes and `openid-client`               | 2026-10-27 | Proposed                                         |
| [0021](0021-passkey-sign-in.md)                              | Passkey sign-in on our own thin layer over `@simplewebauthn`        | 2026-11-19 | Proposed                                         |
| [0022](0022-knowledge-note-structure.md)                     | Notes have front matter and fixed sections, defined once, checked   | 2026-11-24 | Accepted; supersedes part of 0019 §2.1 and §3    |
| [0023](0023-mcp-oauth-sign-in.md)                            | OAuth sign-in for MCP clients on `@node-oauth/oauth2-server`        | 2026-11-26 | Proposed                                         |
| [0024](0024-agent-publish-rule.md)                           | The server decides when an AI agent's item is published             | 2026-12-01 | Proposed; 6, 7 superseded by 0025; 0029 amends   |
| [0025](0025-publish-on-owners-word.md)                       | Two OAuth-only tools publish a held suggestion the owner names      | 2026-12-02 | Proposed; extended by 0027 and 0032              |
| [0026](0026-architecture-model.md)                           | The architecture model: groups, layers, rules, core free of Payload | 2026-12-04 | Accepted; supersedes part of 0002                |
| [0027](0027-revise-on-owners-word.md)                        | An OAuth-only tool drafts a revision of a live item the owner names | 2026-12-11 | Proposed; extends 0025; 0032 amends              |
| [0028](0028-load-heavy-client-parts-where-used.md)           | Heavy client parts load lazily through one entry, within a budget   | 2026-12-14 | Proposed; adds to 0026                           |
| [0029](0029-filing-never-publishes.md)                       | Filing never publishes; only the site's publisher does              | 2026-12-14 | Proposed; amends 0024; amended by 0032           |
| [0030](0030-publisher-after-separate-review.md)              | The site's publisher publishes only after a separate review         | 2026-12-15 | Proposed; runs 0024's rule; 6 amended by 0031    |
| [0031](0031-publisher-live-check-and-report.md)              | The publisher checks its items live; reports list its decisions     | 2026-12-15 | Proposed; adds to 0030                           |
| [0032](0032-standing-permission-daily-run.md)                | The daily run publishes routine items on a standing permission      | 2026-12-28 | Proposed; extends 0025, amends 0027, 0029        |
| [0033](0033-real-neighborhood-photos.md)                     | Real photos: originals kept, private details out before the upload  | 2027-01-01 | Accepted; the look in articles is open           |
| [0034](0034-homepage-opens-on-one-photo.md)                  | The homepage opens on one photo; no carousel until needed           | 2027-01-01 | Accepted; the look is open                       |

Template for a new record: **Context** (the problem and the forces), **Decision**, **Consequences**
(what gets easier, what gets harder), **Links** (issues, PRs, sources).
