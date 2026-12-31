// Payload entry: the users, passkey and pending-link collections and their retention tasks, for
// payload.config.ts. It is Payload's composition root, as server.ts is Next.js's (decision 0026
// §1.4, the owner's decision of 2026-12-12 on #1809): it binds the hooks and tasks to the use cases
// and the store through the area's adapter, so a hook knows only the port (#1901, #1902). Nothing it
// loads may be server-only, because the Payload command line (migrations, seed) loads it outside
// Next.js.
import { accountHookFlows } from './application/accountHookFlows'
import type { AccountFlowsFor } from './cms/flows'
import { keepAccountEmails as keepEmails } from './cms/keepAccountEmails'
import { passkeyChallengeRetentionTask as challengeRetention } from './cms/passkeyRetention'
import { createPasskeys } from './cms/passkeys'
import { socialLinkRetentionTask as linkRetention } from './cms/socialLinkRetention'
import { createUsers } from './cms/users'
import { accountsAdapter } from './data/adapter'

export { PasskeyChallenges } from './cms/passkeyChallenges'
export { SocialLinkRequests } from './cms/socialLinkRequests'
export { noVerifyMutation } from './cms/verifyFromSiteOnly'

/**
 * The flows of one request: the notes' use cases on this request's hook stores, its log and the
 * server's clock, read when a note's hook runs (#1904), and the checks and clean-up, the store's own
 * members for this request with no use case between (decision 0016, #1902).
 */
const flowsFor: AccountFlowsFor = (req) => ({
  ...accountHookFlows({
    ...accountsAdapter.hooksFor(req),
    log: req.payload.logger,
    clock: () => new Date(),
  }),
  ...accountsAdapter.housekeepingFor(req),
})

/**
 * The accounts, with their hooks bound to this area's adapter, and Payload's reset and confirmation
 * emails written by it (#2107).
 */
export const Users = createUsers({ flowsFor, linkEmails: accountsAdapter.linkEmails })

/** The saved passkeys, with the note on an admin's delete bound to this area's adapter. */
export const Passkeys = createPasskeys({ flowsFor })

/**
 * For Email verification's retention, for the task's request: the confirmed addresses an account
 * still uses (#274).
 */
export const keepAccountEmails = keepEmails(flowsFor)

/** The hourly task that deletes expired passkey challenges (#1313). */
export const passkeyChallengeRetentionTask = challengeRetention(flowsFor)

/** The hourly task that deletes expired pending Google links (#1338). */
export const socialLinkRetentionTask = linkRetention(flowsFor)

/**
 * The account references for the CMS's request (#1880): the names another area shows, for
 * `payload.config.ts` to hand News for a post's authors.
 */
export const accountNamesFor = accountsAdapter.namesFor

/**
 * The accounts AI agents act as, for the CMS's request (#1928): each one's id, its name and whether
 * it is an agent's. `payload.config.ts` hands it to AI agent access, for its publisher (#1929) and
 * its check on every MCP call (#1936).
 */
export const agentAccounts = accountsAdapter.agentAccountsFor

/**
 * The stored account an agent's credential acts as, or null when it is gone or no longer an
 * agent's (#1928): for the MCP plugin, which applies collection access to it, never for a core.
 * `payload.config.ts` hands it to AI agent access, which reads it on every MCP call with an access
 * token (#1936).
 */
export const findAgentUser = accountsAdapter.agentUser
