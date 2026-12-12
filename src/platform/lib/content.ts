import type { MediaLicense } from './mediaLicenses'

/**
 * Content shapes a module's types may hold (docs/architecture/README.md, "Layers"). They are our
 * own, not the CMS's: the Payload adapter kit builds them (`toImageRef`, `toRichTextValue` in
 * `src/platform/payload/`), so the core compiles with no CMS installed.
 */

declare const richTextBrand: unique symbol

/**
 * A rich-text document. Opaque to the core: a domain type carries it and never looks inside. Only
 * the rich-text renderer (`src/platform/richtext/`) and the Payload adapter kit know its shape.
 */
export type RichTextValue = { readonly [richTextBrand]: 'RichTextValue' }

/** A smaller copy of an image the CMS made, such as `og`, the crop for link previews */
export type ImageVersion = {
  url: string
  width: number | null
  height: number | null
}

/** An uploaded image (or, in rich text, a video), with only what the site reads. */
export interface ImageRef {
  /** Same id, same upload: a page draws a photo used at several sizes once */
  id: number
  /** The address to load it from, as the CMS gives it (`getMediaUrl` makes it drawable) */
  url: string | null
  alt: string
  width?: number | null
  height?: number | null
  /** Where the subject is, in percent from the left and from the top; the centre when unset */
  focalX?: number | null
  focalY?: number | null
  /** The smaller copies, by name; only those with a file are listed */
  sizes?: Readonly<Record<string, ImageVersion>>
  caption?: RichTextValue | null
  /** Who made it, as the photo credit names them */
  credit?: string | null
  license?: MediaLicense | null
  licenseUrl?: string | null
  /** Where it came from, when it isn't our own */
  sourceUrl?: string | null
  /** Tells a video from an image */
  mimeType?: string | null
  /** The stored file's name: a video is played from it */
  filename?: string | null
  /** The last edit, which keeps a replaced file from being served from a cache */
  updatedAt?: string | null
}

/** A CMS link resolved to where it goes, for `Button` and `Link` (`resolveLink()` builds it). */
export type ResolvedLink = {
  href: string
  label: string
  /** Opens in a new tab */
  external: boolean
  /** The look the editor chose; the UI maps it to a `Button` variant */
  appearance: 'default' | 'outline' | 'accent'
}
