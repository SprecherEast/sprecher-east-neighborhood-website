import type { Media } from '@/payload-types'
import type { ImageRef, ImageVersion } from '@/platform/lib'

import { toRichTextValue } from './richTextValue'

/** The smaller copies Payload made, keeping only those with a file (a skipped size has none) */
function toVersions(sizes: Media['sizes']): Record<string, ImageVersion> {
  return Object.fromEntries(
    Object.entries(sizes ?? {}).flatMap(([name, size]) =>
      size?.url
        ? [[name, { url: size.url, width: size.width ?? null, height: size.height ?? null }]]
        : [],
    ),
  )
}

/**
 * The image an upload field holds, as our own `ImageRef`: the one place Payload's media record
 * becomes the site's image, for every module's mappers. The field holds the image once it is
 * loaded (`depth` ≥ 1), and only its id otherwise, which shows as no image.
 */
export function toImageRef(value: number | Media | null | undefined): ImageRef | null {
  if (typeof value !== 'object' || value === null) return null
  return {
    id: value.id,
    url: value.url ?? null,
    alt: value.alt,
    width: value.width ?? null,
    height: value.height ?? null,
    focalX: value.focalX ?? null,
    focalY: value.focalY ?? null,
    sizes: toVersions(value.sizes),
    caption: toRichTextValue(value.caption),
    credit: value.credit ?? null,
    license: value.license ?? null,
    licenseUrl: value.licenseUrl ?? null,
    sourceUrl: value.sourceUrl ?? null,
    mimeType: value.mimeType ?? null,
    filename: value.filename ?? null,
    updatedAt: value.updatedAt || null,
  }
}
