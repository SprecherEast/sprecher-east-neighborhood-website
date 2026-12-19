import { getPayload, type Payload, type PayloadRequest } from 'payload'

/**
 * The site's Payload, for the stores (#1901). The config is imported at the first call, never when
 * this file loads: `payload.config.ts` loads Accounts' adapter through `cms.ts`, and must never
 * load itself (as Email verification's adapter does, #1892). `cron` also starts Payload's job
 * runners, if nothing started them yet, as a password sign-in asks (`session.ts`).
 */
export async function sitePayload(options: { cron?: boolean } = {}): Promise<Payload> {
  return getPayload({ config: (await import('@payload-config')).default, ...options })
}

/**
 * The Payload a read runs on: a CMS hook's own request's (`req.payload`), as Contact forms' hooks
 * use theirs (#1881), so the caller can pass `req` on and the read joins that request's
 * transaction; without a request, the site's. Only the CMS hooks' stores pass one (#1901).
 */
export async function payloadFor(req?: PayloadRequest): Promise<Payload> {
  return req ? req.payload : sitePayload()
}
