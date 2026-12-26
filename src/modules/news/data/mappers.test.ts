import { describe, expect, expectTypeOf, it } from 'vitest'

import type { Category, Media, Post, Search } from '@/payload-types'
import { toImageRef } from '@/platform/payload/imageRef'

import {
  type SEARCH_RESULT_FIELDS,
  toArchiveRequest,
  toPostDetail,
  toPostSummary,
  toSearchResult,
} from './mappers'

const image = { id: 4, alt: 'Park shelter', url: '/api/media/file/park.jpg' } as Media
const hero = { id: 5, alt: 'Street', url: '/api/media/file/street.jpg' } as Media
const news = { id: 1, title: 'Neighborhood News', slug: 'neighborhood-news' } as Category
const city = { id: 2, title: 'City Updates', slug: 'city-updates' } as Category
const content: Post['content'] = {
  root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 },
}

const related: Post = {
  id: 8,
  slug: 'park-cleanup',
  title: 'Park cleanup recap',
  content,
  publishedAt: '2026-09-01T12:00:00.000Z',
  categories: [news],
  meta: { description: 'Thanks, everyone.', image },
  updatedAt: '2026-09-01T12:00:00.000Z',
  createdAt: '2026-09-01T12:00:00.000Z',
}

const doc: Post = {
  id: 7,
  slug: 'road-study',
  title: 'Road study hearings',
  heroImage: hero,
  content,
  relatedPosts: [related, 9],
  categories: [news, city],
  meta: { title: 'Hearings', description: 'Public hearings.', image },
  publishedAt: '2026-10-01T12:00:00.000Z',
  populatedAuthors: [{ id: '1', name: 'Ana' }, { id: '2', name: null }, { id: '3', name: 'Ben' }],
  updatedAt: '2026-10-02T12:00:00.000Z',
  createdAt: '2026-09-30T12:00:00.000Z',
}

describe('toPostSummary', () => {
  it('keeps what a card shows and names the image', () => {
    expect(toPostSummary(doc)).toEqual({
      id: '7',
      kind: 'post',
      slug: 'road-study',
      title: 'Road study hearings',
      publishedAt: '2026-10-01T12:00:00.000Z',
      categories: [
        { id: '1', title: 'Neighborhood News' },
        { id: '2', title: 'City Updates' },
      ],
      description: 'Public hearings.',
      image: toImageRef(image),
      source: null,
      currentUntil: null,
    })
  })

  it('turns missing fields into null and an empty category list', () => {
    expect(toPostSummary({ id: 3, slug: 'hello', title: 'Hello' })).toEqual({
      id: '3',
      kind: 'post',
      slug: 'hello',
      title: 'Hello',
      publishedAt: null,
      categories: [],
      description: null,
      image: null,
      source: null,
      currentUntil: null,
    })
  })

  it('gives "Current until" as the day the editor picked (#1817)', () => {
    // The admin's day-only picker saves noon UTC on that day; an agent may send midnight
    for (const activeUntil of ['2026-12-08T12:00:00.000Z', '2026-12-08T00:00:00.000Z']) {
      expect(toPostSummary({ ...doc, activeUntil }).currentUntil).toBe('2026-12-08')
    }
    expect(toPostSummary({ ...doc, activeUntil: null }).currentUntil).toBeNull()
  })

  it('drops categories and images that are only ids (not loaded)', () => {
    const summary = toPostSummary({
      id: 3,
      slug: 'hello',
      title: 'Hello',
      categories: [1, city],
      meta: { image: 4 },
    })
    expect(summary.categories).toEqual([{ id: '2', title: 'City Updates' }])
    expect(summary.image).toBeNull()
  })

  it('names a category without a title "Untitled category"', () => {
    const summary = toPostSummary({ ...doc, categories: [{ ...news, title: '' }] })
    expect(summary.categories).toEqual([{ id: '1', title: 'Untitled category' }])
  })
})

describe('toPostDetail', () => {
  it('is always a post, and its type says so, so the post page never links as an event', () => {
    expect(toPostDetail(doc).kind).toBe('post')
    expectTypeOf(toPostDetail(doc).kind).toEqualTypeOf<'post'>()
  })

  it('adds the hero, content, byline names, dates and search-engine fields', () => {
    expect(toPostDetail(doc)).toMatchObject({
      heroImage: hero,
      content,
      authors: ['Ana', 'Ben'],
      createdAt: '2026-09-30T12:00:00.000Z',
      updatedAt: '2026-10-02T12:00:00.000Z',
      meta: { title: 'Hearings', description: 'Public hearings.', image },
    })
  })

  it('maps the title band backdrop, one crop per screen size, and none when no crop is loaded (#1024)', () => {
    const crop = { id: 11, alt: 'Field', url: '/api/media/file/field.jpg' } as Media
    expect(toPostDetail({ ...doc, backdrop: { desktop: crop, phone: 12 } }).backdrop).toEqual({
      phone: null,
      tablet: null,
      desktop: toImageRef(crop),
    })
    expect(toPostDetail(doc).backdrop).toBeNull()
    expect(toPostDetail({ ...doc, backdrop: { phone: 12 } }).backdrop).toBeNull()
  })

  it('keeps only the related posts the reader may see, in the editor’s order', () => {
    // A related post the reader may not see (a draft) comes back as its id only
    expect(toPostDetail(doc).relatedPosts).toEqual([toPostSummary(related)])
  })

  it('has no authors, related posts or images when none are set', () => {
    expect(toPostDetail(related)).toMatchObject({
      heroImage: null,
      authors: [],
      relatedPosts: [],
      meta: { title: null, description: 'Thanks, everyone.', image },
    })
  })
})

describe('toArchiveRequest (#617)', () => {
  it('asks for the latest posts in the block’s categories, loaded or not, as opaque ids', () => {
    expect(toArchiveRequest({ populateBy: 'collection', limit: 6, categories: [news, 2] })).toEqual({
      source: 'latest',
      limit: 6,
      categoryIds: ['1', '2'],
    })
  })

  it('leaves an empty limit and empty categories for the use case to read', () => {
    expect(toArchiveRequest({ populateBy: 'collection' })).toEqual({
      source: 'latest',
      limit: null,
      categoryIds: [],
    })
    expect(
      toArchiveRequest({ populateBy: 'collection', limit: null, categories: null }),
    ).toMatchObject({ limit: null, categoryIds: [] })
  })

  it('gives the picked posts the reader may see, in the editor’s order', () => {
    expect(
      toArchiveRequest({
        populateBy: 'selection',
        selectedDocs: [
          { relationTo: 'posts', value: related },
          { relationTo: 'posts', value: 9 },
          { relationTo: 'posts', value: doc },
        ],
      }),
    ).toEqual({ source: 'picked', posts: [toPostSummary(related), toPostSummary(doc)] })
  })

  it('gives no posts when nothing is picked', () => {
    expect(toArchiveRequest({ populateBy: 'selection', selectedDocs: null })).toEqual({
      source: 'picked',
      posts: [],
    })
    expect(toArchiveRequest({})).toEqual({ source: 'picked', posts: [] })
  })
})

describe('toSearchResult', () => {
  const hit: Pick<Search, 'id' | keyof typeof SEARCH_RESULT_FIELDS> = {
    id: 12,
    doc: { relationTo: 'posts', value: 7 },
    title: 'Road study hearings',
    slug: 'road-study',
    categories: [
      { relationTo: 'categories', categoryID: '1', title: 'Neighborhood News' },
      { relationTo: 'categories', categoryID: '2', title: '' },
    ],
    meta: { title: 'Hearings', description: 'Public hearings.', image },
  }

  it('shows a search entry as a post card, with the categories it copied', () => {
    expect(toSearchResult(hit)).toEqual({
      // The entry's own id, not the post's (7)
      id: '12',
      kind: 'post',
      slug: 'road-study',
      title: 'Road study hearings',
      publishedAt: null,
      categories: [
        { id: '1', title: 'Neighborhood News' },
        { id: '2', title: 'Untitled category' },
      ],
      description: 'Public hearings.',
      image: toImageRef(image),
      source: null,
      // Search lists every post, whatever its day, and the index doesn't copy it
      currentUntil: null,
      cancelled: false,
    })
  })

  it('says an event is an event, so it links to the event’s page, not a post’s (#200)', () => {
    const event = { ...hit, doc: { relationTo: 'events' as const, value: 3 }, slug: 'council' }
    expect(toSearchResult(event)).toMatchObject({ kind: 'event', slug: 'council' })
  })

  it('leaves out an entry without a slug: it has no page to link to', () => {
    expect(toSearchResult({ ...hit, slug: null })).toBeNull()
  })

  it('turns missing fields into empty text, null and an empty category list', () => {
    expect(toSearchResult({ id: 13, doc: { relationTo: 'events', value: 3 }, slug: 'x' })).toEqual({
      id: '13',
      kind: 'event',
      slug: 'x',
      title: '',
      publishedAt: null,
      categories: [],
      description: null,
      image: null,
      source: null,
      currentUntil: null,
      cancelled: false,
    })
  })

  it('gives a copied category without an id an empty one, which names no category', () => {
    const copy = { relationTo: 'categories' as const, categoryID: null, title: 'Parks' }
    expect(toSearchResult({ ...hit, categories: [copy] })?.categories).toEqual([
      { id: '', title: 'Parks' },
    ])
  })

  it('marks a cancelled event, as its own card does (#471)', () => {
    const event = { ...hit, doc: { relationTo: 'events' as const, value: 3 }, cancelled: true }
    expect(toSearchResult(event)?.cancelled).toBe(true)
  })

  it('shows the source the entry copied, linking only an http(s) address (#492)', () => {
    expect(
      toSearchResult({ ...hit, sourceName: 'WisDOT', sourceUrl: 'https://wisconsindot.gov/' })
        ?.source,
    ).toEqual({ name: 'WisDOT', url: 'https://wisconsindot.gov/' })
    expect(
      toSearchResult({ ...hit, sourceName: 'WisDOT', sourceUrl: 'javascript:alert(1)' })?.source,
    ).toEqual({ name: 'WisDOT', url: null })
  })
})
