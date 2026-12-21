# Decision 0026: Events

This file is the part of [decision 0026](../0026-architecture-model.md) for Events: what this
area's refactoring changed in what the record says, and how its work moved on. The record names this file
once, in its section 3.4, and is not edited for this area's progress. [How this folder works](README.md).

- **Covers:** `src/modules/events`
- **Epic:** #1776 (closed)

## Changes

Oldest first. Add one entry at the end for each step that changes what the record says about this
area or moves its work on, in the shape the [README](README.md) gives.

- **Amended:** 2026-12-07, the Events pilot (#1776, #1777), on the owner's decisions of 2026-12-06 recorded on the epic (a small port in the use cases' terms, a thin translator, "events a visitor may see", editor preview and caching at the edge, lint on for Events with no exceptions, the pattern written here): §3.2 says how an area moves onto its storage port; L4 and L12 become partly enforced (Events); L12 lets the entry files import the area's one adapter file, which exports only the adapter typed by its ports, and lint and the scan check it.
- **Amended:** 2026-12-07, step 3 of the Events pilot (#1776, #1778), within the same decisions: the categorized trait's read port is a kernel file (`src/platform/lib/categorized.ts`) the Payload adapter kit implements; D2's "the owner lists it in its contract" is read from the `DATA_LINKS` list the adapter kit keeps beside that store (`src/platform/payload/categoryLinks.ts`), not from the kernel, because the rows name collection slugs and stored field paths (item 3); §3.2 says how an area moves onto the trait.
- **Amended:** 2026-12-07, step 4 of the Events pilot (#1776, #1765), on the owner's decision of 2026-12-06 recorded on #1765: `next/cache` in a `cms/` hook breaks L7 as written, so the scan counts Next.js and React in `cms/` under L7 (item 20), not L8, and L7 becomes partly enforced; the coupling includes the route patterns the hooks knew, so the hooks only announce through the Content changed port and the route knowledge moves to its Next.js adapter at the app edge; §3.2 says how.
- **Amended:** 2026-12-10, from the Events and categories review (#1818, #1828), within the same decisions: a data link to the content base is declared by the base, from the content type that stores the field, whichever area's code made it, so the "this week" block's row category (Events' block, stored in Site pages' layout) is a row of `DATA_LINKS`; §3.2 says so.
- **Amended:** 2026-12-19, step 8 of the Site pages epic (#1911, #1919), within the same decisions: Events answers for its own events when another area's redirect leads to one: `EventStore` gains `findSlug` (the slug of the event a visitor may see with an id, or `null`), held by the contract suite on the Payload adapter and the fake, and `server.ts` exports `findEventAddress`, which makes the address in `ui/eventsHref.ts`; Events' core builds no address. §3.1 item 22 is done for Events' side; the join is in the app shell.
- **Amended:** 2026-12-20, a follow-up to the News reads track's shared id helpers (#1875, #2066), within the same decisions: Events' listing drops its own "matches no event" filter for the adapter kit's `MATCHES_NO_ROW`, and its contract test builds stored category ids with `toStoredIds`, both from `src/platform/payload/storedId.ts`, so no copy of what the kit shares is left in Events. No rule or table of the record changes, and every listing is the same.
