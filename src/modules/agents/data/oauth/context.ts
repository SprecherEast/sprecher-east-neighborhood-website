import { getPayload, type Payload } from 'payload'

/**
 * The Payload the sign-in runs on. The config is imported only when it is first asked for, because
 * `payload.config.ts` loads this file through `cms.ts` and `data/adapter.ts` and must never load
 * itself (#1930).
 */
export const getOAuthPayload = async (): Promise<Payload> =>
  getPayload({ config: (await import('@payload-config')).default })
