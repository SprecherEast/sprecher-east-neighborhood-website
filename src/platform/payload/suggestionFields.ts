import { isDeepStrictEqual } from 'node:util'

import type { ItemId, PostChanges, PostDraft, Provenance, SuggestedItem } from '@/platform/lib'
import { relationId, type Relation } from '@/platform/lib/relationId'
import { root } from '@/platform/lib/lexicalNodes'

import { toRichTextValue } from './richTextValue'
import { toItemId, toStoredId } from './storedId'

/*
 * The fields an event and a post store the same way, for the content types' suggestion bindings
 * (#1871): the title, slug, body, categories and cover, and the link preview's title and picture.
 * A post's last current day is read here too, `null` on an event. What else differs (the card text,
 * an event's day and place) stays in each binding. An id that is no
 * stored id names nothing, so the mappers answer `null` for it and the store refuses.
 */

/** A stored document, as read at depth 0. */
export type StoredDoc = Record<string, unknown>

/** A stored group field (the SEO tab's `meta`, say) as an object to read; anything else is empty. */
export const objectOf = (value: unknown): StoredDoc =>
  typeof value === 'object' && value !== null ? (value as StoredDoc) : {}

/** The text of a stored field, or `null` when it holds none. */
export const textOf = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const refOf = (value: unknown): ItemId | null => {
  const id = relationId(value as Relation | null | undefined)
  return id === null ? null : toItemId(id)
}

/** The stored ids of a list of ids, or `null` when one of them is no stored id. */
const storedIds = (ids: readonly ItemId[]): number[] | null => {
  const stored = ids.map(toStoredId)
  return stored.every((id) => id !== null) ? stored : null
}

/** The stored id of a picture: `undefined` is no change, `null` no picture, `false` no such id. */
const pictureId = (id: ItemId | null | undefined): number | null | undefined | false =>
  id === undefined || id === null ? id : (toStoredId(id) ?? false)

/** What a new suggestion stores in the fields every event and post shares. */
export function sharedStored(suggestion: SuggestedItem): StoredDoc | null {
  const categories = storedIds(suggestion.categoryIds)
  const heroImage = pictureId(suggestion.imageId)
  if (categories === null || heroImage === false) return null
  return {
    title: suggestion.title,
    slug: suggestion.slug,
    content: suggestion.body,
    categories,
    heroImage: heroImage ?? null,
  }
}

/** The shared fields of a stored document, as the draft reads them. */
export function sharedDraft(doc: StoredDoc): Omit<PostDraft, 'summary' | 'previewSummary'> {
  const meta = objectOf(doc.meta)
  const categories = Array.isArray(doc.categories) ? doc.categories : []
  return {
    title: textOf(doc.title) ?? '',
    previewTitle: textOf(meta.title),
    body: toRichTextValue((doc.content ?? root([])) as { root: object }),
    coverId: refOf(doc.heroImage),
    previewImageId: refOf(meta.image),
    // Stored at noon UTC on the day; an event stores none, so it reads as `null`
    currentUntil: textOf(doc.activeUntil)?.slice(0, 10) || null,
    categoryIds: categories.flatMap((category) => refOf(category) ?? []),
  }
}

/** What every save writes by itself: a difference there is no change to the item. */
const BOOKKEEPING = new Set(['id', '_status', 'createdAt', 'updatedAt', 'publishDecision'])

/**
 * The fields in which two stored versions of an item differ, the SEO tab's one by one
 * (`meta.title`). It compares every stored field, known to the bindings or not, so no change is
 * left out; an empty field and a missing one are the same.
 */
export function differingFields(live: StoredDoc, latest: StoredDoc): string[] {
  const keys = (a: StoredDoc, b: StoredDoc) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
  const differs = (a: unknown, b: unknown) => !isDeepStrictEqual(a ?? null, b ?? null)
  return keys(live, latest).flatMap((key) => {
    if (BOOKKEEPING.has(key)) return []
    if (key !== 'meta') return differs(live[key], latest[key]) ? [key] : []
    const [was, is] = [objectOf(live.meta), objectOf(latest.meta)]
    return keys(was, is).flatMap((name) => (differs(was[name], is[name]) ? [`meta.${name}`] : []))
  })
}

/** Where a stored item came from, from the review queue's fields; `null` where it names none. */
export const provenanceOf = (doc: StoredDoc): Provenance => ({
  sourceName: textOf(doc.sourceName),
  sourceUrl: textOf(doc.sourceUrl),
  externalId: textOf(doc.externalId),
  agentRunId: textOf(doc.agentRunId),
})

/**
 * What the shared fields of a save change, with the binding's own changes added (`own.data`, and
 * `own.meta` for the SEO tab's fields it owns); `meta` is merged into the stored one, so what a
 * save doesn't name stays as it is. `null` when a picture id is no stored id.
 */
export function sharedChanges(
  changes: PostChanges,
  latest: StoredDoc,
  own: { data?: StoredDoc; meta?: StoredDoc } = {},
): StoredDoc | null {
  const cover = pictureId(changes.coverId)
  const preview = pictureId(changes.previewImageId)
  if (cover === false || preview === false) return null
  const meta: StoredDoc = {
    ...(changes.previewTitle !== undefined ? { title: changes.previewTitle } : {}),
    ...(preview !== undefined ? { image: preview } : {}),
    ...own.meta,
  }
  const data: StoredDoc = {
    ...(changes.title !== undefined ? { title: changes.title } : {}),
    ...(changes.body !== undefined ? { content: changes.body } : {}),
    ...(cover !== undefined ? { heroImage: cover } : {}),
    ...own.data,
  }
  return Object.keys(meta).length > 0
    ? { ...data, meta: { ...objectOf(latest.meta), ...meta } }
    : data
}
