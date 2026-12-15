import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { PUBLISHED } from '@/platform/payload/published'

import type { PageSitemapEntry } from '../domain/types'
import { toPageDetail } from './mappers'

/** The stored page at `slug`, read as a visitor (`draft: false`) or as the editor's preview. */
async function findPage(slug: string, draft: boolean) {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'pages',
    draft,
    limit: 1,
    pagination: false,
    // Editors previewing a draft see it; visitors get what access allows (published pages)
    overrideAccess: draft,
    where: { slug: { equals: slug } },
  })

  const page = result.docs[0]
  return page ? toPageDetail(page) : null
}

/** The published page at `slug` a visitor may see, or `null`. */
export const getPageBySlug = (slug: string) => findPage(slug, false)

/** The editor's preview of the page at `slug`: its latest edit, drafts included, or `null`. */
export const getPageDraftBySlug = (slug: string) => findPage(slug, true)

/** Every published page's slug and last edit. */
export async function listPageSlugs(): Promise<PageSitemapEntry[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'pages',
    draft: false,
    depth: 0,
    limit: 1000,
    pagination: false,
    overrideAccess: false,
    where: PUBLISHED,
    select: { slug: true, updatedAt: true },
  })

  return result.docs.map(({ slug, updatedAt }) => ({ slug, updatedAt }))
}
