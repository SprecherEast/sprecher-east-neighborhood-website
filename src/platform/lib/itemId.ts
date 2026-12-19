/*
 * The id of a stored item (an event, a category) as the core sees it (decision 0026 §3.2, #1826):
 * text, whatever the store keeps. The core only carries an id it was given back to the store that
 * gave it, compares two ids for equality and uses one as a key; it never does arithmetic on one or
 * reads a number into it. Each store translates at its edge (the Payload adapter kit's
 * `storedId.ts`), and treats an id it never gave as one that names nothing. The Content changed
 * port names an item listed by its id with the same text (`contentChanged.ts`).
 */

/** An item's id, opaque to the core: text a store gave, handed back to it unchanged. */
export type ItemId = string

/**
 * The longest text an id may be, with room for every store's ids (whole numbers, object ids,
 * UUIDs): an edge that takes an id from a form or a URL refuses longer text before any lookup
 * (#1908). Each store's adapter checks its own ids fit (the Payload kit's `storedId.test.ts`).
 */
export const MAX_ITEM_ID_LENGTH = 64
