import type { Payload } from 'payload'

import type { PublishRuleSettingsStore } from '../../domain/ports'

/*
 * The publish rule's site-wide settings on Payload (#1502, #1933): the admin-only global
 * (`cms/publishRuleSettings.ts`), read past access, since the server reads it for an agent that may
 * not, and populated one level, so the listed categories come with their slugs through the global's
 * own relation field (a data link the content base declares, `categoryLinks.ts`). No `server-only`
 * guard: `cms.ts` loads it through `data/adapter.ts` for `payload.config.ts`, which the Payload
 * command line loads outside Next.js.
 */

const SETTINGS = 'publish-rule-settings'

/** The settings on `payload`, read at every call; anything unreadable is "off, no categories". */
export const payloadPublishRuleSettings = (payload: Payload): PublishRuleSettingsStore => ({
  async read() {
    try {
      const settings = await payload.findGlobal({ slug: SETTINGS, depth: 1, overrideAccess: true })
      const categories = (settings.categories ?? []).flatMap((category) =>
        typeof category === 'object' && category !== null && typeof category.slug === 'string'
          ? [category.slug]
          : [],
      )
      return { switchOn: settings.directPublishing === true, categories }
    } catch {
      return { switchOn: false, categories: [] }
    }
  },
})
