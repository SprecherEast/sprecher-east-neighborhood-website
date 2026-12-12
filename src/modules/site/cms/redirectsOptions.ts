import type { redirectsPlugin } from '@payloadcms/plugin-redirects'

import { isAdmin } from '@/platform/payload/roles'

import { revalidateRedirects } from './revalidateRedirects'

type RedirectsOptions = Parameters<typeof redirectsPlugin>[0]

/**
 * The redirects plugin's setup: admin-only access, a note on the `from` field, and the site's
 * cache of redirects expired when one is saved. `payload.config.ts` names the collections a
 * redirect may point at, since site imports no other module (0008).
 */
export const createRedirectsOptions = (
  collections: NonNullable<RedirectsOptions['collections']>,
): RedirectsOptions => ({
  collections,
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
              description: 'You will need to rebuild the website when changing this field.',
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
