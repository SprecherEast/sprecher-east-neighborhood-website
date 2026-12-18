import type { ItemId } from '@/platform/lib/itemId'

/*
 * Where a redirect leads, in the area's own words (decision 0026 §3.2, #1917): the store answers
 * with a destination, and the use case turns it into the address a visitor is sent to.
 */

/**
 * The kinds of item a redirect may lead to, each with its content type as addresses
 * (`documentHref`) and cache tags name it. Written once: the stores and the cache read it here.
 */
export const LINKED_ITEM_CONTENT_TYPES = { page: 'pages', post: 'posts', event: 'events' } as const

/** A kind of item a redirect may lead to. */
export type LinkedItemType = keyof typeof LINKED_ITEM_CONTENT_TYPES

/** An item a redirect leads to: its kind, and its id as the store gave it. */
export type LinkedItem = { readonly type: LinkedItemType; readonly id: ItemId }

/**
 * Where a redirect leads, as the editor chose: an address they typed, or an item, which is sent
 * to wherever it is published now.
 */
export type RedirectDestination =
  | { readonly kind: 'address'; readonly address: string }
  | { readonly kind: 'item'; readonly item: LinkedItem }

/**
 * Whether `address` is a path on this site: it starts with one `/`, so a browser never reads it
 * as another host (`//host` or `/\host`). An item's address must be one, so a redirect to an item
 * never leads off the site, whatever a store gives.
 */
export const isSiteAddress = (address: string): boolean => /^\/(?![/\\])/.test(address)
