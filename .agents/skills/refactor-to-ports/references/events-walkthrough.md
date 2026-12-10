# The Events area: the worked example

Events was the first business area moved onto its ports (decision 0026, §3.2). Use its files as
the pattern; copy the shape, not the names.

## The steps, as pull requests

1. **Kernel types.** The area's image and rich-text types came from Payload; they moved to our own
   types in the shared kernel first, so the core's types were free before its code was.
2. **The storage port.** One pull request: the port, the contract suite, both stores, the use cases
   moved onto the port, the binding, and lint switched on for the area. The pull request held a
   before and after table of the area's map findings by rule (L3, L4 and L12 down to none) and named
   its one intended visible difference.
3. **Categories through the shared trait.** The area's category reads went through the kernel's
   category port and its data links, with the trait's own contract suite.
4. **Hooks.** The `cms/` hooks stopped importing Next.js and knowing routes: they announce through
   the Content changed port (`src/platform/lib/contentChanged.ts`), with the hook helper in
   `src/platform/payload/contentChangeHooks.ts` and the Next.js side at the app edge in
   `src/app/nextContentChanged.ts` (record §3.2, "How a hook announces a change"). Events names its
   content in `domain/contentKind.ts` and announces from `cms/events.ts`. News, Site pages and
   Directory announce through the same port.

## Where each piece lives

| Piece                  | File in `src/modules/events/`                                                     |
| ---------------------- | --------------------------------------------------------------------------------- |
| The ports              | `domain/ports.ts`: the read store, the preview store, the adapter type            |
| Opaque paging bookmark | `domain/bookmark.ts`                                                              |
| Use cases              | `application/`: each reads storage only through what it is given, the store first |
| Payload adapter        | the existing `data/` queries and mappers, reached only through `data/adapter.ts`  |
| The one adapter value  | `data/adapter.ts`: exports a single typed value for `server.ts`                   |
| In-memory fake         | `testing/inMemoryEventStore.ts`                                                   |
| Contract suite         | `testing/eventStoreContract.ts` and `testing/contract/`                           |
| Suite on the fake      | `testing/inMemoryEventStore.test.ts`                                              |
| Suite on Payload       | `data/eventStore.test.ts`, on an in-memory database                               |
| Binding                | `server.ts`: per-request memo, and draft mode choosing the preview store          |
| Links, labels, props   | `ui/eventsHref.ts`, `ui/listingLabels.ts`, `ui/thisWeekProps.ts`                  |
| Today                  | read in `server.ts` and `actions.ts`, passed to every use case                    |

The shared category trait is `src/platform/lib/categorized.ts` (the port and its rules) with its
Payload side in `src/platform/payload/categoryStore.ts`, and the declared data links (rule D2) in
`src/platform/payload/categoryLinks.ts`.

## What it taught

- The port came out smaller than the old queries: only what the use cases call. Paging, ordering and
  "what a visitor may see" became promises of the port, checked by the contract, rather than Payload
  options passed in from the core.
- One contract run on both stores is what makes the fake safe to test use cases on.
- Switching the lint rules on in the same pull request as the port keeps the work from sliding back.
