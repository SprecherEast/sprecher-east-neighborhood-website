import type { Metadata } from 'next'

import { draftMode } from 'next/headers'
import React from 'react'
import { homeStatic } from '@/endpoints/seed/home-static'

import { heroHasPhoto } from '@/modules/site'
import {
  getPageBySlug,
  listPageSlugs,
  PageHero,
  RenderBlocks,
  toSiteHero,
} from '@/modules/site/server'
import { generateMeta } from '@/platform/seo/generateMeta'
import { HOME_PAGE_SLUG } from '@/platform/lib/documentHref'
import { LivePreviewListener } from '@/platform/payload/site/LivePreviewListener.client'
import { PageBackdrop } from '@/platform/ui/PageBackdrop'
import { PayloadRedirects } from '../redirects'
import { pageBlocks } from './pageBlocks'

// A scheduled publish or unpublish runs outside a request, where Next can't refresh the cache, so
// the page also re-renders every 10 minutes (#141, decision 0011)
export const revalidate = 600

export async function generateStaticParams() {
  try {
    const pages = await listPageSlugs()
    return pages.filter(({ slug }) => slug !== HOME_PAGE_SLUG).map(({ slug }) => ({ slug }))
  } catch (error) {
    console.error('[pages] generateStaticParams failed; falling back to []', error)
    return []
  }
}

type Args = {
  params: Promise<{
    slug?: string
  }>
}

export default async function Page({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const { slug = HOME_PAGE_SLUG } = await paramsPromise
  // Decode to support slugs with special characters
  const decodedSlug = decodeURIComponent(slug)
  const url = '/' + decodedSlug

  // Remove the fallback once your website is seeded. The starter home page has no blocks.
  const page =
    (await getPageBySlug(decodedSlug)) ??
    (slug === HOME_PAGE_SLUG
      ? {
          slug: homeStatic.slug,
          title: homeStatic.title,
          hero: toSiteHero(homeStatic.hero),
          layout: [],
          backdrop: null,
          meta: null,
        }
      : null)

  if (!page) {
    return <PayloadRedirects url={url} />
  }

  const { hero, layout, backdrop } = page

  return (
    <article className="pb-0">
      {/* Allows redirects for valid pages too */}
      <PayloadRedirects disableNotFound url={url} />

      {draft && <LivePreviewListener />}

      {/* One early picture: the hero's photo when it has one, else the backdrop (#2036) */}
      <PageBackdrop image={backdrop} firstScreen={!heroHasPhoto(hero)}>
        {hero && <PageHero {...hero} />}
        {/* Above the hero: its photo runs on under the first block and fades out there (#1304) */}
        <div className="relative z-10">
          <RenderBlocks blocks={layout} components={pageBlocks} />
        </div>
      </PageBackdrop>
    </article>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = HOME_PAGE_SLUG } = await paramsPromise
  // Decode to support slugs with special characters
  const decodedSlug = decodeURIComponent(slug)
  const page = await getPageBySlug(decodedSlug)

  return generateMeta({ doc: page })
}
