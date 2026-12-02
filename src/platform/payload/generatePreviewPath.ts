import type { PayloadRequest, CollectionSlug } from 'payload'

const collectionPrefixMap: Partial<Record<CollectionSlug, string>> = {
  posts: '/posts',
  events: '/events',
  pages: '',
}

/** The site path of a published item: its collection's prefix and its slug, encoded for any character. */
export const publicPath = (collection: keyof typeof collectionPrefixMap, slug: string): string =>
  `${collectionPrefixMap[collection]}/${encodeURIComponent(slug)}`

type Props = {
  collection: keyof typeof collectionPrefixMap
  /** Missing when the document has no slug yet; then there is no preview */
  slug: string | null | undefined
  req: PayloadRequest
}

export const generatePreviewPath = ({ collection, slug }: Props) => {
  // Allow empty strings, e.g. for the homepage
  if (slug === undefined || slug === null) {
    return null
  }

  // Encode to support slugs with special characters
  const encodedSlug = encodeURIComponent(slug)

  const encodedParams = new URLSearchParams({
    slug: encodedSlug,
    collection,
    path: publicPath(collection, slug),
    previewSecret: process.env.PREVIEW_SECRET || '',
  })

  const url = `/next/preview?${encodedParams.toString()}`

  return url
}
