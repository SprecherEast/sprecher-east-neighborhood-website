import type { Metadata } from 'next'

import type { ImageRef } from '@/platform/lib'

import { mergeOpenGraph } from './mergeOpenGraph'
import { toAbsoluteURL } from '@/platform/lib/getURL'
import { SITE_NAME } from './siteName'
import { documentHref } from '@/platform/payload/documentHref'

const getImageURL = (image?: ImageRef | null) => {
  if (image) {
    const url = image.sizes?.og?.url || image.url
    if (url) return toAbsoluteURL(url)
  }

  return toAbsoluteURL('/images/photo.jpeg')
}

/** What the metadata reads from a page, post or event, as its module maps it */
type DocWithMeta = {
  slug?: string | null
  title?: string | null
  meta?: { title?: string | null; description?: string | null; image?: ImageRef | null } | null
}

export const generateMeta = async (args: { doc: DocWithMeta | null }): Promise<Metadata> => {
  const { doc } = args

  const meta = doc?.meta

  const ogImage = getImageURL(meta?.image)

  // The SEO title, else the document's own title. The layout's template adds the site name after
  // either; with neither, the name alone is the whole title, so it shows once, not twice.
  const ownTitle = meta?.title || doc?.title
  const title = ownTitle || SITE_NAME

  return {
    description: meta?.description,
    openGraph: mergeOpenGraph({
      description: meta?.description || '',
      images: ogImage
        ? [
            {
              url: ogImage,
            },
          ]
        : undefined,
      title,
      url: typeof doc?.slug === 'string' ? documentHref('pages', doc.slug) : '/',
    }),
    title: ownTitle || { absolute: SITE_NAME },
  }
}
