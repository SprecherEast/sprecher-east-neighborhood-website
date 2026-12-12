// Server-only entry: the composition root. It binds the use case to the Payload adapter and reads
// the clock, and exports the components pages render (decision 0026 §1.4 and §3.2). The build guard
// stays here, out of the use case.
import 'server-only'

import { verificationAdapter } from './data/adapter'
import * as linkStatus from './application/getConfirmationLinkStatus'

export { ConfirmEmail } from './ui/ConfirmEmail.client'

/** Where the confirmation link in `value` stands (#391), as of now. */
export const getConfirmationLinkStatus = (value: unknown) =>
  linkStatus.getConfirmationLinkStatus(verificationAdapter.confirmations, Date.now(), value)
