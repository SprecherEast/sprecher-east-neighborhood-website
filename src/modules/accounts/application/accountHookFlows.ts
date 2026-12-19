import type { AccountHookFlows, AccountHookStores, AccountLog } from '../domain/ports'
import { notePasskeyRemoved } from './notePasskeyRemoved'
import { notePasswordReset } from './notePasswordReset'

/** What one request's flows run on: the adapter's hook stores and the CMS's log. */
export type AccountHookFlowDeps = AccountHookStores & { log: AccountLog }

/**
 * Runs a note and logs a failure under `what`, with only the error's class name: a database or
 * mail error carries values such as an address. It always resolves, so a note never undoes or
 * fails the operation it is about.
 */
async function logged(log: AccountLog, what: string, note: () => Promise<void>): Promise<void> {
  try {
    await note()
  } catch (error) {
    log.error(`${what} failed (${error instanceof Error ? error.name : typeof error})`)
  }
}

/**
 * The flows Accounts' CMS hooks ask of the core, bound to one request's stores and log (decision
 * 0026 §3.2, the owner's decision of 2026-12-12 on #1809, #1901), with the clock read when the
 * hook runs. `cms.ts` binds them to the adapter; the use-case tests bind them to the in-memory
 * stores.
 */
export const accountHookFlows = (deps: AccountHookFlowDeps): AccountHookFlows => ({
  passkeyWasRemoved: ({ account, label }) =>
    logged(deps.log, 'Passkey removed note', () =>
      notePasskeyRemoved(deps, { account, label, at: new Date() }),
    ),
  passwordWasReset: (account) =>
    logged(deps.log, 'Password reset note', () =>
      notePasswordReset(deps, { account, at: new Date() }),
    ),
})
