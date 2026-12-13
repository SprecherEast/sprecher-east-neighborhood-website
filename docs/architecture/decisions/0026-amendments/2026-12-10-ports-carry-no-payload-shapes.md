# A port carries no Payload shapes or ids

- **Date:** 2026-12-10
- **Issues and PRs:** #1818, #1826

From the Events and categories review (#1818, #1826), within the same decisions: a port carries no Payload result shape or storage-generated id either, so the kernel's paging results (`FeedPage`, `FeedMore`) use the site's own names and ids cross ports as the kernel's opaque `ItemId`; §3.2 says so.
