import type { GenerateTitle, GenerateURL } from '@payloadcms/plugin-seo/types'

import type { Event, Page, Post } from '@/payload-types'
import { getServerSideURL } from '@/platform/lib/getURL'
import { SITE_NAME } from '@/platform/seo/siteName'

/** What fills the SEO tab's title and address (`seoTab`) when an editor asks the SEO plugin to. */

export const generateTitle: GenerateTitle<Post | Page | Event> = ({ doc }) => {
  return doc?.title || SITE_NAME
}

// Not the kernel's `documentHref`, which puts the home page at `/`: the address here is `/home`
export const generateURL: GenerateURL<Post | Page | Event> = ({ doc, collectionConfig }) => {
  const url = getServerSideURL()

  if (!doc?.slug) return url

  if (collectionConfig?.slug === 'events') {
    return `${url}/events/${doc.slug}`
  }

  if (collectionConfig?.slug === 'posts') {
    return `${url}/posts/${doc.slug}`
  }

  return `${url}/${doc.slug}`
}
