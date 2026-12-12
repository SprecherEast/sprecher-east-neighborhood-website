import type { Block, CollectionConfig } from 'payload'
import { draftVersions, previewAdmin, titleField } from '@/platform/payload/contentCollection'
import { slugField } from 'payload'

import { populatePublishedAt } from '@/platform/payload/populatePublishedAt'
import { draftContentAccess } from '@/platform/payload/draftContentAccess'
import { imagesOnly } from '@/platform/payload/imagesOnly'
import { seoTab } from '@/platform/payload/seoTab'
import type { ContentChanged } from '@/platform/lib'
import { announcePublishedChanges } from '@/platform/payload/contentChangeHooks'

import { PAGE_CONTENT } from '../domain/contentKind'
import { hero } from './hero'

/**
 * The Pages collection. `payload.config.ts` passes in the page-builder blocks: the site's own
 * (`SITE_LAYOUT_BLOCKS`) and other modules' (the contact form), so site imports no module (0008),
 * and the port its saves are announced through.
 */
export const createPagesCollection = ({
  layoutBlocks,
  contentChanged,
}: {
  layoutBlocks: Block[]
  contentChanged: ContentChanged
}): CollectionConfig<'pages'> => ({
  slug: 'pages',
  access: draftContentAccess,
  // This config controls what's populated by default when a page is referenced
  // https://payloadcms.com/docs/queries/select#defaultpopulate-collection-config-property
  // Type safe if the collection slug generic is passed to `CollectionConfig` - `CollectionConfig<'pages'>
  defaultPopulate: {
    title: true,
    slug: true,
  },
  admin: {
    defaultColumns: ['title', 'slug', 'updatedAt'],
    ...previewAdmin('pages'),
    useAsTitle: 'title',
  },
  fields: [
    titleField(),
    {
      type: 'tabs',
      tabs: [
        {
          fields: [hero],
          label: 'Hero',
        },
        {
          fields: [
            {
              name: 'layout',
              type: 'blocks',
              blocks: layoutBlocks,
              required: true,
              admin: {
                initCollapsed: true,
              },
            },
          ],
          label: 'Content',
        },
        seoTab(),
      ],
    },
    {
      name: 'publishedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
      },
    },
    {
      name: 'backdrop',
      type: 'upload',
      relationTo: 'media',
      filterOptions: imagesOnly,
      admin: {
        description:
          'An optional photo shown faded and grayed behind the whole page, under its text. Pick a wide, level photo with a quiet sky or field; the text stays readable in light and dark.',
        position: 'sidebar',
      },
    },
    slugField(),
  ],
  hooks: {
    ...announcePublishedChanges(contentChanged, PAGE_CONTENT),
    beforeChange: [populatePublishedAt],
  },
  versions: draftVersions(50),
})
