// Payload entry: the users, passkey and pending-link collections and their retention tasks, for
// payload.config.ts. It is Payload's composition root, as server.ts is Next.js's (decision 0026
// §1.4, the owner's decision of 2026-12-12 on #1809): it binds the hooks to the use cases through
// the area's adapter, so a hook knows only the port (#1901). Nothing it loads may be server-only,
// because the Payload command line (migrations, seed) loads it outside Next.js.
import { accountHookFlows } from './application/accountHookFlows'
import type { AccountFlowsFor } from './cms/flows'
import { createPasskeys } from './cms/passkeys'
import { createUsers } from './cms/users'
import { accountsAdapter } from './data/adapter'

export { keepAccountEmails } from './cms/keepAccountEmails'
export { PasskeyChallenges } from './cms/passkeyChallenges'
export { passkeyChallengeRetentionTask } from './cms/passkeyRetention'
export { SocialLinkRequests } from './cms/socialLinkRequests'
export { socialLinkRetentionTask } from './cms/socialLinkRetention'
export { noVerifyMutation } from './cms/verifyFromSiteOnly'

/** The flows of one request: the use cases on this request's hook stores, and its log. */
const flowsFor: AccountFlowsFor = (req) =>
  accountHookFlows({ ...accountsAdapter.hooksFor(req), log: req.payload.logger })

/** The accounts, with the note after a password reset bound to this area's adapter. */
export const Users = createUsers({ flowsFor })

/** The saved passkeys, with the note on an admin's delete bound to this area's adapter. */
export const Passkeys = createPasskeys({ flowsFor })
