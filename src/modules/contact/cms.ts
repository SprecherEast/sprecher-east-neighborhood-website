// Payload entry: the form block, the form-builder plugin's options, the step that marks
// messages confirmed (#183), and the retention task and keeper (#274), for payload.config.ts.
// It is Payload's composition root, as server.ts is Next.js's (decision 0026 §1.4, the owner's
// decision of 2026-12-12 on #1809): it binds the hooks to the use cases through the area's adapter,
// so a hook knows only the port. Nothing it loads may be server-only, because the Payload command
// line (migrations, seed) loads it outside Next.js.
import { contactFlows } from './application/contactFlows'
import type { ContactFlowsFor } from './cms/flows'
import { createFormBuilderOptions as formBuilderOptions } from './cms/formBuilder'
import { capFormEmails } from './cms/rateLimits'
import {
  contactRetentionTask as retentionTask,
  keepSendersWithMessages as keepSenders,
} from './cms/retention'
import { markSubmissionsConfirmed as releaseOnConfirmation } from './cms/senderEmail'
import { contactAdapter } from './data/adapter'

export { FormBlock } from './cms/formBlock'

/** The flows of one request: the use cases on this area's adapter, the email cap and the log. */
const flowsFor: ContactFlowsFor = (req) =>
  contactFlows({
    submissions: contactAdapter.submissionsFor(req),
    sender: contactAdapter.formEmailSenderFor(req),
    cap: (emails) => capFormEmails(emails, req.payload.logger),
    log: req.payload.logger,
  })

/** The form-builder plugin's options, with the hooks bound to this area's adapter. */
export const createFormBuilderOptions = (
  bindings: Omit<Parameters<typeof formBuilderOptions>[0], 'flowsFor'>,
) => formBuilderOptions({ ...bindings, flowsFor })

/**
 * For Email verification, for the confirming request: once an address is confirmed, releases its
 * messages' held emails and marks them confirmed, in that request's transaction.
 */
export const markSubmissionsConfirmed = releaseOnConfirmation(flowsFor)

/** The hourly task that deletes old messages under the owner's retention rules (#274). */
export const contactRetentionTask = retentionTask(flowsFor)

/**
 * For Email verification's retention, for the task's request: the confirmed addresses a kept
 * message still needs.
 */
export const keepSendersWithMessages = keepSenders(flowsFor)
