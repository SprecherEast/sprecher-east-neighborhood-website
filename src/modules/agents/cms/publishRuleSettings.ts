import type { GlobalConfig, PayloadRequest } from 'payload'

import { isAdmin } from '@/platform/payload/roles'

export const PUBLISH_RULE_SETTINGS = 'publish-rule-settings'

/**
 * The site-wide side of the publish rule (#1502), admin-only: one switch that turns direct
 * publishing by AI agents on or off for every client at once, and the categories an item must be
 * filed under to be published directly. Off, or with no category listed, everything an agent
 * sends is a draft. A change applies on the next call: the tool reads this at every call.
 */
export const PublishRuleSettings: GlobalConfig = {
  slug: PUBLISH_RULE_SETTINGS,
  label: 'Publish rule',
  typescript: { interface: 'PublishRuleSettings' },
  admin: {
    group: 'Agents',
    description:
      'When an AI agent may publish a new routine event or post at once. Everything else it sends waits as a draft for staff.',
  },
  // Set explicitly: Payload's default would let any signed-in account read and edit it (#140)
  access: { read: isAdmin, update: isAdmin },
  fields: [
    {
      name: 'directPublishing',
      type: 'checkbox',
      label: 'Let AI agents publish routine items directly',
      defaultValue: false,
      admin: {
        description:
          'Off: everything an AI agent sends is a draft. On: a new event or post is published at once only when every condition of the publish rule holds and its client has the publish scope.',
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
          'Every category of an item must be listed here for it to be published directly. Empty: nothing is published directly.',
      },
    },
  ],
}

/** The switch and the listed category slugs, read by the server; anything unreadable is "off". */
export async function readPublishRuleSettings(
  req: PayloadRequest,
): Promise<{ switchOn: boolean; categories: string[] }> {
  try {
    const settings = await req.payload.findGlobal({
      slug: PUBLISH_RULE_SETTINGS,
      depth: 1,
      overrideAccess: true,
    })
    const categories = (settings.categories ?? []).flatMap((category) =>
      typeof category === 'object' && category !== null && typeof category.slug === 'string'
        ? [category.slug]
        : [],
    )
    return { switchOn: settings.directPublishing === true, categories }
  } catch {
    return { switchOn: false, categories: [] }
  }
}
