import { getPayload, type Payload } from 'payload'

/**
 * The site's Payload, for the stores (#1901). The config is imported at the first call, never when
 * this file loads: `payload.config.ts` loads Accounts' adapter through `cms.ts`, and must never
 * load itself (as Email verification's adapter does, #1892). `cron` also starts Payload's job
 * runners, if nothing started them yet, as a password sign-in asks (`session.ts`).
 */
export async function sitePayload(options: { cron?: boolean } = {}): Promise<Payload> {
  return getPayload({ config: (await import('@payload-config')).default, ...options })
}
