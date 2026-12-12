import type { CollectionConfig } from 'payload'

import { draftContentAccess } from '@/platform/payload/draftContentAccess'
import type { ContentChanged } from '@/platform/lib'

import { FAQ_CATEGORIES } from '../domain/categories'
import { FAQ_CONTENT } from '../domain/contentKind'
import { listedEntry } from './listedEntry'
import { orderField } from './orderField'

/** The FAQ collection; `payload.config.ts` passes the port its saves are announced through. */
export const createFaq = ({
  contentChanged,
}: {
  contentChanged: ContentChanged
}): CollectionConfig<'faq'> => ({
  slug: 'faq',
  defaultSort: 'order',
  access: draftContentAccess,
  admin: {
    defaultColumns: ['question', 'category', 'order', '_status', 'updatedAt'],
    useAsTitle: 'question',
  },
  fields: [
    {
      name: 'question',
      type: 'text',
      required: true,
    },
    {
      name: 'answer',
      type: 'richText',
      required: true,
    },
    {
      name: 'category',
      type: 'select',
      options: [...FAQ_CATEGORIES],
      defaultValue: 'general',
    },
    orderField(),
    {
      name: 'publishedAt',
      type: 'date',
      admin: { position: 'sidebar' },
    },
  ],
  ...listedEntry(contentChanged, FAQ_CONTENT),
})
