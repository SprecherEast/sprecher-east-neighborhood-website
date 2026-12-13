# Events pilot: the categorized trait

- **Date:** 2026-12-07
- **Issues and PRs:** #1776, #1778

Step 3 of the Events pilot (#1776, #1778), within the same decisions: the categorized trait's read port is a kernel file (`src/platform/lib/categorized.ts`) the Payload adapter kit implements; D2's "the owner lists it in its contract" is read from the `DATA_LINKS` list the adapter kit keeps beside that store (`src/platform/payload/categoryLinks.ts`), not from the kernel, because the rows name collection slugs and stored field paths (item 3); §3.2 says how an area moves onto the trait.
