import type { CollectionConfig } from 'payload'
import {
  addressSlugField,
  draftVersions,
  previewAdmin,
  titleField,
} from '@/platform/payload/contentCollection'
import { TITLE_HEADINGS, articleEditor } from '@/platform/payload/headingsEditor'

import { suggestibleContentAccess } from '@/platform/payload/draftContentAccess'
import { RICH_TEXT_BLOCKS } from '@/platform/richtext/blockConfigs'
import {
  holdSuggestions,
  REVIEW_QUEUE_FIELDS,
  SUGGESTIONS_FILTER,
} from '@/platform/payload/reviewQueue'
import { bandBackdropField } from '@/platform/payload/bandBackdrop'
import { seoTab } from '@/platform/payload/seoTab'
import type { ContentChanged } from '@/platform/lib'
import { announcePublishedChanges } from '@/platform/payload/contentChangeHooks'

import { type AuthorNamesFor, createPopulateAuthors } from './populateAuthors'
import { POST_CONTENT } from '../domain/contentKind'

/**
 * The posts collection; `payload.config.ts` passes the port its saves are announced through and
 * Accounts's reader of the authors' names (#1880).
 */
export const createPosts = ({
  contentChanged,
  authorNames,
}: {
  contentChanged: ContentChanged
  authorNames: AuthorNamesFor
}): CollectionConfig<'posts'> => ({
  slug: 'posts',
  defaultSort: '-publishedAt',
  access: suggestibleContentAccess,
  defaultPopulate: {
    title: true,
    slug: true,
    categories: true,
    publishedAt: true,
    // A related post or a picked one is read as a card too, and the card carries its last current
    // day (#1817), which the shelf rule reads; no card shows it
    activeUntil: true,
    meta: {
      image: true,
      description: true,
    },
    // Cards show where the news came from (#483)
    sourceName: true,
    sourceUrl: true,
  },
  admin: {
    components: { beforeListTable: [SUGGESTIONS_FILTER] },
    defaultColumns: ['title', 'slug', '_status', 'moderationStatus', 'updatedAt'],
    ...previewAdmin('posts'),
    useAsTitle: 'title',
  },
  fields: [
    titleField(),
    {
      type: 'tabs',
      tabs: [
        {
          fields: [
            {
              name: 'heroImage',
              type: 'upload',
              relationTo: 'media',
            },
            bandBackdropField(),
            {
              name: 'content',
              type: 'richText',
              editor: articleEditor(RICH_TEXT_BLOCKS, TITLE_HEADINGS),
              label: false,
              required: true,
            },
          ],
          label: 'Content',
        },
        {
          fields: [
            {
              name: 'relatedPosts',
              type: 'relationship',
              admin: {
                position: 'sidebar',
              },
              filterOptions: ({ id }) => {
                return {
                  id: {
                    not_in: [id],
                  },
                }
              },
              hasMany: true,
              relationTo: 'posts',
            },
            {
              name: 'categories',
              type: 'relationship',
              admin: {
                position: 'sidebar',
              },
              hasMany: true,
              relationTo: 'categories',
            },
          ],
          label: 'Meta',
        },
        seoTab(),
      ],
    },
    {
      name: 'publishedAt',
      type: 'date',
      admin: {
        date: {
          pickerAppearance: 'dayAndTime',
        },
        position: 'sidebar',
      },
      hooks: {
        beforeChange: [
          ({ siblingData, value }) => {
            if (siblingData._status === 'published' && !value) {
              return new Date()
            }
            return value
          },
        ],
      },
    },
    // The last day a post is current (#1817): from the next day it leaves the News list and the
    // latest-news lists for Past news, keeping its address. Empty keeps it current. The rule is
    // News's (`domain/current.ts`); this is only where it is stored.
    {
      name: 'activeUntil',
      type: 'date',
      label: 'Current until',
      admin: {
        date: { pickerAppearance: 'dayOnly', displayFormat: 'MMM d, yyyy' },
        description:
          'Optional: the last day this post is current news. The next day it moves from the ' +
          'News list to Past news and keeps its address, so links to it still work. Leave ' +
          'empty to keep it on the News list.',
        position: 'sidebar',
      },
    },
    {
      name: 'authors',
      type: 'relationship',
      admin: {
        position: 'sidebar',
      },
      hasMany: true,
      relationTo: 'users',
    },
    // This field is only filled by the `populateAuthors` hook, with each author's id and name read
    // through Accounts (#1880), because accounts are private. GraphQL will also not return mutated
    // user data that differs from the underlying schema
    {
      name: 'populatedAuthors',
      type: 'array',
      access: {
        update: () => false,
      },
      admin: {
        disabled: true,
        readOnly: true,
      },
      fields: [
        {
          name: 'id',
          type: 'text',
        },
        {
          name: 'name',
          type: 'text',
        },
      ],
    },
    addressSlugField(),
    ...REVIEW_QUEUE_FIELDS,
  ],
  hooks: {
    ...announcePublishedChanges(contentChanged, POST_CONTENT),
    beforeChange: [holdSuggestions],
    afterRead: [createPopulateAuthors(authorNames)],
  },
  versions: draftVersions(50),
})
