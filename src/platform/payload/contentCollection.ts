import {
  slugField,
  type CollectionConfig,
  type Field,
  type RowField,
  type TextFieldSingleValidation,
} from 'payload'
import { text } from 'payload/shared'

import { isAddressSegment, SLUG_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/platform/lib'

import { generatePreviewPath } from './generatePreviewPath'

type PreviewCollection = Parameters<typeof generatePreviewPath>[0]['collection']

/**
 * The admin settings that open a post, event or page's real page from its draft: the Preview
 * button and Live Preview (refreshed on autosave) both go to the same address. Spread into the
 * collection's `admin`. A document with no slug yet has no preview.
 */
export const previewAdmin = (
  collection: PreviewCollection,
): Pick<NonNullable<CollectionConfig['admin']>, 'livePreview' | 'preview'> => ({
  livePreview: {
    url: ({ data, req }) => generatePreviewPath({ slug: data?.slug, collection, req }),
  },
  preview: (data, { req }) =>
    generatePreviewPath({
      slug: typeof data?.slug === 'string' ? data.slug : undefined,
      collection,
      req,
    }),
})

/**
 * Draft and publish for a content collection: autosave (the interval keeps Live Preview fresh)
 * and scheduled publishing, with this many versions kept per document.
 */
export const draftVersions = (maxPerDoc: number): NonNullable<CollectionConfig['versions']> => ({
  drafts: { autosave: { interval: 100 }, schedulePublish: true },
  maxPerDoc,
})

/**
 * The title every content collection starts with. Payload's own `maxLength` stops a title longer
 * than `TITLE_MAX_LENGTH` (#633), and the note says why, so an editor isn't surprised.
 */
export const titleField = (): Field => ({
  name: 'title',
  type: 'text',
  required: true,
  maxLength: TITLE_MAX_LENGTH,
  admin: {
    description: `Up to ${TITLE_MAX_LENGTH} characters, checked when you publish: a longer title wraps badly on a phone and doesn't fit in the breadcrumb trail. Put the rest in the summary or the body.`,
  },
})

type SlugFieldArgs = NonNullable<Parameters<typeof slugField>[0]>

const SLUG_NOTE =
  'Use only letters, numbers, hyphens and underscores: no slashes, dots or spaces. The slug is one part of the address.'

// Payload's own text checks (required, length) first, then the shape of an address part
const validateSlug: TextFieldSingleValidation = (value, options) => {
  const base = text(value, options)
  if (base !== true || value === null || value === undefined || value === '') return base
  return isAddressSegment(value) || SLUG_NOTE
}

/**
 * Payload's slug field, which formats a typed slug only when the item is created, with every
 * later save held to the same shape (#838): one safe part of an address, so a rename can't point
 * an old address somewhere else or off the site. Every collection with a slug uses it.
 */
export const addressSlugField = (args?: SlugFieldArgs): RowField => {
  const row = slugField(args)
  return {
    ...row,
    fields: row.fields.map((field) =>
      field.type === 'text' && field.name === (args?.name ?? 'slug') && field.hasMany !== true
        ? { ...field, maxLength: SLUG_MAX_LENGTH, validate: validateSlug }
        : field,
    ),
  }
}
