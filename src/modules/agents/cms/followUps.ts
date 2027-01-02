import type { CollectionConfig, TextFieldSingleValidation } from 'payload'

import { getServerSideURL } from '@/platform/lib/getURL'
import { isAdminOrEditor } from '@/platform/payload/roles'

import {
  FOLLOW_UP_CAPS as CAPS,
  FOLLOW_UP_COLLECTIONS,
  FOLLOW_UP_STATUSES,
  FOLLOW_UPS,
  isLookAt,
} from '../domain/followUps'

/**
 * The follow-ups list (#2284): what on the site needs another look, and when. Every date of a
 * published timeline is on it by itself (`cms/followUpSync.ts`), so an editor keeps typing a
 * timeline where it always was; staff and agents add anything else. Staff edit it here; agents
 * reach it only through `findFollowUps` and `saveFollowUps` (`cms/tools/followUps.ts`), and
 * visitors never.
 */

const DAY = { date: { pickerAppearance: 'dayOnly', displayFormat: 'MMM d, yyyy' } } as const

/** A page of the site itself counts too, since a development copy has no https address. */
const isOwnPage = (value: unknown) =>
  typeof value === 'string' &&
  value.length <= CAPS.lookAt &&
  value.startsWith(`${getServerSideURL()}/`)

const validateLookAt: TextFieldSingleValidation = (value) =>
  isLookAt(value) ||
  isOwnPage(value) ||
  `A web address starting with https://, at most ${CAPS.lookAt} characters`

export const FollowUps: CollectionConfig = {
  slug: FOLLOW_UPS,
  labels: { singular: 'Follow-up', plural: 'Follow-ups' },
  access: {
    create: isAdminOrEditor,
    read: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  admin: {
    group: 'Agents',
    useAsTitle: 'check',
    defaultColumns: ['check', 'nextLook', 'status', 'item', 'expected'],
    description:
      'What on the site needs another look, and when. Dates on a published timeline come here by ' +
      'themselves within the hour and leave when the timeline changes. To put one away, mark it ' +
      'handled: a deleted one comes back.',
  },
  defaultSort: 'nextLook',
  disableDuplicate: true,
  fields: [
    {
      name: 'check',
      type: 'text',
      required: true,
      maxLength: CAPS.check,
      admin: { description: 'What to find out, such as “Are the 2027 tax rates out?”' },
    },
    {
      name: 'lookAt',
      type: 'text',
      required: true,
      validate: validateLookAt,
      admin: { description: 'The web address where the answer will be.' },
    },
    {
      name: 'item',
      type: 'relationship',
      relationTo: [...FOLLOW_UP_COLLECTIONS],
      index: true,
      admin: {
        description: 'The post, event or page to update. Deleting that removes its follow-ups.',
      },
    },
    { name: 'note', type: 'textarea', maxLength: CAPS.note },
    {
      name: 'nextLook',
      type: 'date',
      required: true,
      index: true,
      admin: { position: 'sidebar', description: 'The day to look next.', ...DAY },
    },
    {
      name: 'expected',
      type: 'text',
      maxLength: CAPS.expected,
      admin: {
        position: 'sidebar',
        description: 'When the answer is expected, in words: “Early December”.',
      },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      index: true,
      options: [...FOLLOW_UP_STATUSES],
      admin: { position: 'sidebar' },
    },
    {
      name: 'lastLookedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'When an AI agent last looked.',
        date: { pickerAppearance: 'dayAndTime' },
      },
    },
    // Only the hourly job writes these two: which timeline date a row stands for, and its last day
    { name: 'milestone', type: 'text', unique: true, index: true, admin: { hidden: true } },
    { name: 'lastDay', type: 'text', admin: { hidden: true } },
  ],
  timestamps: true,
}
