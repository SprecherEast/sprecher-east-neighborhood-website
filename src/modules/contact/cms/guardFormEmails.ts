import type { BeforeEmail } from '@payloadcms/plugin-form-builder/types'

import type { FormSubmission } from '@/payload-types'
import { toItemId } from '@/platform/payload/storedId'

import { toSafeFormEmail } from '../domain/formEmails'
import { withSenderNote } from '../domain/heldEmail'
import { toEmailDelivery } from '../domain/senderEmail'
import type { ContactFlowsFor } from './flows'
import { HELD_EMAILS } from './heldEmails'
import { capFormEmails } from './rateLimits'

/**
 * The form builder's `beforeEmail`: applies the form-email rules (`domain/formEmails.ts`) to each
 * email a submission is about to send, then the site-wide hourly cap. The plugin formats the
 * emails in the order of the form's own email settings, so each is matched to its setting by
 * position. An unconfirmed sender's emails are held instead of sent, and a message missing the
 * email its form asks for sends none (#287). The submission is stored either way. The form's
 * settings come through the flows of the hook's own request (`flowsFor`, bound in `cms.ts`); a
 * form that is gone sends nothing.
 */
export const guardFormEmails =
  (flowsFor: ContactFlowsFor): BeforeEmail<FormSubmission> =>
  async (emails, { data, req }) => {
    const form = data?.form
    const id = typeof form === 'object' && form !== null ? form.id : form
    if (id === undefined || id === null) return []

    const found = await flowsFor(req).formEmailSettings(toItemId(id))
    if (!found) return []
    const { emails: settings, fields } = found

    const allowed = emails.flatMap((email, index) => {
      const decision = toSafeFormEmail(email, settings?.[index])
      if (!decision.send) {
        req.payload.logger.warn('Form email addressed from submitted data was not sent')
        return []
      }
      if (decision.fromReplaced) {
        req.payload.logger.warn(
          'Form email From used submitted data; sent from the default address',
        )
      }
      if (decision.replyToReplaced) {
        req.payload.logger.warn(
          'Form email Reply-To from submitted data was not one address; replies go to the sender address',
        )
      }
      return [decision.email]
    })

    // A message reaches the owner only once its sender confirms their address (#274, #287)
    const delivery = toEmailDelivery({
      senderEmail: data?.senderEmail,
      confirmed: data?.emailConfirmed,
      fields,
    })
    if (delivery === 'drop') {
      req.payload.logger.warn('Form message without the email its form asks for: no email sent')
      return []
    }
    if (delivery === 'hold') {
      // Until then its emails wait on the submission, and the confirmation sends them. The
      // submission's id isn't known here; `requestSenderConfirmation`, the next hook, stores them.
      // The plugin types this hook's arguments without `context`, so they travel on `req`
      req.context[HELD_EMAILS] = allowed
      return []
    }
    return capFormEmails(withSenderNote(allowed, data?.senderEmail), req.payload.logger)
  }
