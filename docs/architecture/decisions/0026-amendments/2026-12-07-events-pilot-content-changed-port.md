# Events pilot: the Content changed port

- **Date:** 2026-12-07
- **Issues and PRs:** #1776, #1765

Step 4 of the Events pilot (#1776, #1765), on the owner's decision of 2026-12-06 recorded on #1765: `next/cache` in a `cms/` hook breaks L7 as written, so the scan counts Next.js and React in `cms/` under L7 (item 20), not L8, and L7 becomes partly enforced; the coupling includes the route patterns the hooks knew, so the hooks only announce through the Content changed port and the route knowledge moves to its Next.js adapter at the app edge; §3.2 says how.
