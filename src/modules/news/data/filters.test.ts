import { describe, expect, it } from 'vitest'

import { PUBLISHED } from '@/platform/payload/published'

import { latestPostsWhere, listingWhere, searchMatch, shelfWhere } from './filters'

const TODAY = '2026-12-08T00:00:00.000Z'
/** The News list's posts on `TODAY`: no "current until" day, or one on that day or later */
const CURRENT = {
  or: [{ activeUntil: { exists: false } }, { activeUntil: { greater_than_equal: TODAY } }],
}

describe('searchMatch', () => {
  it('matches the query anywhere in the title, slug, or search-engine title or description', () => {
    expect(searchMatch('council')).toEqual({
      or: [
        { title: { like: 'council' } },
        { 'meta.description': { like: 'council' } },
        { 'meta.title': { like: 'council' } },
        { slug: { like: 'council' } },
      ],
    })
  })

  it('has no filter for an empty query, so every search entry is listed', () => {
    expect(searchMatch('')).toBeUndefined()
  })
})

describe('latestPostsWhere', () => {
  it('keeps only published posts current on the day (#1817)', () => {
    expect(latestPostsWhere({ today: TODAY })).toEqual({ and: [PUBLISHED, CURRENT] })
  })

  it('leaves out the given posts, by their stored ids', () => {
    expect(latestPostsWhere({ today: TODAY, excludeIds: ['5', '2'] })).toEqual({
      and: [PUBLISHED, CURRENT, { id: { not_in: [5, 2] } }],
    })
  })

  it('leaves out nothing for an id that names no stored post (#1826)', () => {
    expect(latestPostsWhere({ today: TODAY, excludeIds: ['5', 'abc', '-1'] })).toEqual({
      and: [PUBLISHED, CURRENT, { id: { not_in: [5] } }],
    })
    expect(latestPostsWhere({ today: TODAY, excludeIds: ['abc'] })).toEqual({
      and: [PUBLISHED, CURRENT],
    })
  })

  it('keeps only posts in one of the given categories, by their stored ids', () => {
    expect(latestPostsWhere({ today: TODAY, categoryIds: ['1', '3'] })).toEqual({
      and: [PUBLISHED, CURRENT, { categories: { in: [1, 3] } }],
    })
  })

  it('lists no post when no given category is a stored one (#1826)', () => {
    expect(latestPostsWhere({ today: TODAY, categoryIds: ['1', 'abc'] })).toEqual({
      and: [PUBLISHED, CURRENT, { categories: { in: [1] } }],
    })
    expect(latestPostsWhere({ today: TODAY, categoryIds: ['abc'] })).toEqual({
      and: [PUBLISHED, CURRENT, { id: { exists: false } }],
    })
  })

  it('applies both when both are given', () => {
    expect(latestPostsWhere({ today: TODAY, excludeIds: ['5'], categoryIds: ['1'] })).toEqual({
      and: [PUBLISHED, CURRENT, { id: { not_in: [5] } }, { categories: { in: [1] } }],
    })
  })

  it('ignores empty lists', () => {
    expect(latestPostsWhere({ today: TODAY, excludeIds: [], categoryIds: [] })).toEqual({
      and: [PUBLISHED, CURRENT],
    })
  })
})

describe('the shelves (#1817)', () => {
  it('holds the posts with no day, or a day not yet past, on the News list', () => {
    expect(shelfWhere({ shelf: 'current', today: TODAY })).toEqual(CURRENT)
  })

  it('holds the posts whose day is before today in Past news', () => {
    expect(shelfWhere({ shelf: 'past', today: TODAY })).toEqual({
      activeUntil: { less_than: TODAY },
    })
  })

  it('lists only published posts on either shelf', () => {
    expect(listingWhere({ shelf: 'past', today: TODAY })).toEqual({
      and: [PUBLISHED, { activeUntil: { less_than: TODAY } }],
    })
  })
})
