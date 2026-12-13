import 'server-only'

import { draftMode } from 'next/headers'
import { cache } from 'react'

import { toPageDetail, toPageHeroProps } from '../data/mappers'
import * as pages from '../data/pages'
import type { PageHeroProps } from '../domain/hero'

/**
 * A stored hero as the site draws it, for a page that doesn't come from the database: the starter
 * home page shown before the seed.
 */
export function toSiteHero(hero: Parameters<typeof toPageHeroProps>[0]): PageHeroProps | null {
  return toPageHeroProps(hero)
}

/**
 * The page at `slug` as the site's own `PageDetail`, or `null`: its latest draft in draft mode
 * (editors' preview), otherwise the published version. Cached per request, so the page and its
 * metadata query once.
 */
export const getPageBySlug = cache(
  async (slug: string): Promise<ReturnType<typeof toPageDetail> | null> => {
    const { isEnabled: draft } = await draftMode()
    const page = await pages.getPageBySlug(slug, { draft })
    return page && toPageDetail(page)
  },
)
