import type { BasePayload } from 'payload'

import type { EmailSender } from '../lib/emailSender'

/**
 * The email sender port backed by Payload's configured transport (#1808): the SMTP adapter in
 * production, the server log without one (decision 0004). Built for each request from its Payload
 * instance; passes the email through unchanged and lets a failure reach the caller.
 */
export const payloadEmailSender = ({
  payload,
}: {
  payload: Pick<BasePayload, 'sendEmail'>
}): EmailSender => ({
  async send(email) {
    await payload.sendEmail(email)
  },
})
