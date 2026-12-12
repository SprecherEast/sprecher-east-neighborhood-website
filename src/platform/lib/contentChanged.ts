/*
 * The Content changed port (decision 0026 §3.2, item 20): the CMS says what changed, in the site's
 * own terms, and a listener decides what to refresh. Each area names its kinds once in its
 * `domain/contentKind.ts`. An announcer knows no address, route or
 * framework; the Next.js adapter at the app edge (`src/app/nextContentChanged.ts`) turns each
 * announcement into the pages and cache tags to refresh. Pure.
 */

/** One change visitors can see: which area's content, which kind, and which item. */
export type ContentChange = {
  /** The business area that owns the content, named as its folder is (`events`). */
  readonly area: string
  /** The kind of content inside that area (`event`). */
  readonly type: string
  /** Which item: its slug where it has its own address, else its id as text (an `ItemId`). */
  readonly id: string
  /** The identifier visitors knew before this save, when the save changed it. */
  readonly previousId?: string
}

/** Which content: an area and a kind of content inside it, as each area's domain names it. */
export type ContentKind = Pick<ContentChange, 'area' | 'type'>

/** The one key of a kind (`events/event`), so the announcer and the listener agree on it. */
export const contentKey = ({ area, type }: ContentKind): string => `${area}/${type}`

/** The port: a saved or deleted item is announced once the change is stored. */
export type ContentChanged = {
  /** A listener that fails throws, as any step after the save does. */
  announce(change: ContentChange): void
}
