import type { CollectionConfig } from 'payload'

import { isAdminOrEditor, isNoOne } from '@/platform/payload/roles'

import { LIVE_CHECKS } from '../domain/liveCheck'
import { JUDGMENT_CAPS } from '../domain/publishRule'
import { AGENT_REVIEWS, REVIEW_STATUSES, VERSION_MAX_LENGTH } from '../domain/review'
import { AGENT_RUNS } from '../domain/runs'
import { SUGGESTION_CAPS as CAPS, SUGGESTION_COLLECTIONS } from '../domain/suggestion'

/**
 * The review log (#2043): a separate reviewer's judgment of one waiting scout draft, bound to the
 * version it read, for the site's publisher (#1976). Only the server writes it (`recordReview`
 * through the review log's store, `data/reviews/reviewLog.ts`): no API write reaches it, admins
 * included, so neither the agent that filed a draft nor anyone else can change what was judged.
 * Staff read it, and each review shows under the run that filed the item. Once the publisher put
 * an item live, its live check is recorded here too (#1977): what it came to, when, and how often
 * it had to wait.
 */

const DAY_AND_TIME = { date: { pickerAppearance: 'dayAndTime' } } as const

export const AgentReviews: CollectionConfig = {
  slug: AGENT_REVIEWS,
  access: {
    create: isNoOne,
    read: isAdminOrEditor,
    update: isNoOne,
    delete: isNoOne,
  },
  admin: {
    group: 'Agents',
    useAsTitle: 'title',
    defaultColumns: ['title', 'itemCollection', 'status', 'liveCheck', 'reviewedAt', 'reviewer'],
    description:
      'What a separate AI agent judged of each waiting draft, for the publisher. Only the site writes it.',
  },
  defaultSort: '-reviewedAt',
  fields: [
    {
      name: 'itemCollection',
      type: 'select',
      required: true,
      index: true,
      options: [...SUGGESTION_COLLECTIONS],
    },
    { name: 'itemId', type: 'number', required: true, min: 1, index: true },
    {
      name: 'title',
      type: 'text',
      required: true,
      maxLength: CAPS.title,
      admin: { description: 'The item’s title when it was reviewed.' },
    },
    {
      name: 'version',
      type: 'text',
      required: true,
      maxLength: VERSION_MAX_LENGTH,
      admin: { description: 'The version reviewed: any later save makes the review stale.' },
    },
    { name: 'judgment', type: 'json', required: true },
    {
      name: 'reviewer',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      admin: { position: 'sidebar', description: 'The agent account that reviewed it.' },
    },
    {
      name: 'filingRun',
      type: 'relationship',
      relationTo: AGENT_RUNS,
      index: true,
      admin: { position: 'sidebar', description: 'The run that filed the item.' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [...REVIEW_STATUSES],
      admin: { position: 'sidebar' },
    },
    {
      name: 'reviewedAt',
      type: 'date',
      required: true,
      admin: { position: 'sidebar', ...DAY_AND_TIME },
    },
    { name: 'decidedAt', type: 'date', admin: { position: 'sidebar', ...DAY_AND_TIME } },
    // Room for every reason at once (`HELD_REASONS`, 42 now) and more added later; checked only
    // on save, so a change here needs no migration
    { name: 'reasons', type: 'text', hasMany: true, maxRows: 60, maxLength: JUDGMENT_CAPS.reason },
    { name: 'attempts', type: 'number', min: 0, defaultValue: 0 },
    {
      name: 'liveCheck',
      type: 'select',
      index: true,
      options: [...LIVE_CHECKS],
      admin: {
        position: 'sidebar',
        description:
          'Once published: whether its page and links landed when checked live, or it was taken back.',
      },
    },
    { name: 'liveCheckedAt', type: 'date', admin: { position: 'sidebar', ...DAY_AND_TIME } },
    { name: 'liveCheckTries', type: 'number', min: 0, defaultValue: 0 },
  ],
  timestamps: true,
}
