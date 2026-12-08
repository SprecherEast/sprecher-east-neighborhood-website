/*
 * The Email sender port (decision 0026 §3.2): a use case or a hook hands it one email to send and
 * decides itself what a failure means. It knows no transport, request or framework; the email
 * adapter (`src/platform/email/payloadEmailSender.ts`) sends through Payload's configured
 * transport (decision 0004). Pure.
 */
import type { OutgoingEmail } from './emailLayout'

/** One email with the one address it goes to. */
export type AddressedEmail = OutgoingEmail & { readonly to: string }

/** The port: sends one email. A send that fails rejects; the caller logs or retries it. */
export type EmailSender = {
  send(email: AddressedEmail): Promise<void>
}
