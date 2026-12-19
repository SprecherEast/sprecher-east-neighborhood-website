import 'server-only'

import { cookies, headers } from 'next/headers'

import type { WebRequest } from '@/platform/lib'

/**
 * The Next.js adapter of the Web request port (decision 0026 §3.2, item 19, #1899): Next's own
 * `headers()` and `cookies()` for the request being answered, each read when a store calls it, so
 * one value serves every request. A cookie is set with exactly the flags given, and cleared with
 * Next's `delete`, which sends an empty value that expired in 1970, in the scope given. Bound by
 * the entry files of the areas whose stores read the request (Accounts' `server.ts` and
 * `actions.ts`).
 */
export const nextWebRequest: WebRequest = {
  headers: () => headers(),
  cookies: {
    get: async (name) => (await cookies()).get(name)?.value,
    async set(name, value, flags) {
      ;(await cookies()).set(name, value, flags)
    },
    async clear(name, scope) {
      ;(await cookies()).delete({ name, ...scope })
    },
  },
}
