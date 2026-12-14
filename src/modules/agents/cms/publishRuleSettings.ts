import type { GlobalConfig } from 'payload'

import { isAdmin } from '@/platform/payload/roles'

const PUBLISH_RULE_SETTINGS = 'publish-rule-settings'

/**
 * The site-wide side of the publish rule (#1502), admin-only: one switch that lets the site's
 * publisher (#1976) publish reviewed AI agent suggestions, and the categories a suggestion must be
 * filed under to be published that way. Filing a suggestion never publishes it, whatever this says
 * (#2040, decision 0029). Off, or with no category listed, every suggestion waits as a draft. The
 * server reads it when it decides, through the `PublishRuleSettingsStore` port
 * (`data/publishRule/settings.ts`, #1933).
 */
export const PublishRuleSettings: GlobalConfig = {
  slug: PUBLISH_RULE_SETTINGS,
  label: 'Publish rule',
  typescript: { interface: 'PublishRuleSettings' },
  admin: {
    group: 'Agents',
    description:
      'When the site may publish an AI agent’s suggestion by itself, after a separate review. Filing a suggestion never publishes it, and everything else waits as a draft for staff.',
  },
  // Set explicitly: Payload's default would let any signed-in account read and edit it (#140)
  access: { read: isAdmin, update: isAdmin },
  fields: [
    {
      name: 'directPublishing',
      type: 'checkbox',
      label: 'Let the site publish reviewed routine suggestions',
      defaultValue: false,
      admin: {
        description:
          'Off: every AI agent suggestion stays a draft. On: the site’s publisher publishes a new event or post an agent filed only after a separate review, when every condition of the publish rule holds.',
      },
    },
    {
      name: 'categories',
      type: 'relationship',
      relationTo: 'categories',
      hasMany: true,
      label: 'Categories it may publish under',
      admin: {
        description:
          'Every category of a suggestion must be listed here for the publisher to publish it. Empty: it publishes nothing.',
      },
    },
  ],
}
