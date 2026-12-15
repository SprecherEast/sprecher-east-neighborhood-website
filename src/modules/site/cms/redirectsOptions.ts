import type { redirectsPlugin } from '@payloadcms/plugin-redirects'

import { REDIRECT_TARGETS } from '@/platform/payload/redirectRecords'
import { isAdmin } from '@/platform/payload/roles'

import { revalidateRedirects } from './revalidateRedirects'

type RedirectsOptions = Parameters<typeof redirectsPlugin>[0]

/**
 * The redirects plugin's setup: the collections a redirect may point at (`REDIRECT_TARGETS`,
 * written once), admin-only access, a note on the `from` field, and the site's cache of redirects
 * expired when one is saved.
 */
export const createRedirectsOptions = (): RedirectsOptions => ({
  collections: [...REDIRECT_TARGETS],
  overrides: {
    access: {
      create: isAdmin,
      read: isAdmin,
      update: isAdmin,
      delete: isAdmin,
    },
    // @ts-expect-error - This is a valid override, mapped fields don't resolve to the same type
    fields: ({ defaultFields }) => {
      return defaultFields.map((field) => {
        if ('name' in field && field.name === 'from') {
          return {
            ...field,
            admin: {
              description:
                'The address to send visitors from, starting with /. The site follows the change once you save.',
            },
          }
        }
        return field
      })
    },
    hooks: {
      afterChange: [revalidateRedirects],
    },
  },
})
