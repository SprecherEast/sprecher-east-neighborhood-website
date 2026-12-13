import { runAction } from '@/platform/service'

import type { SignInValues } from '../domain/credentials'
import type { AccountStore } from '../domain/ports'
import { serverError, type ActionResult, type SignInFailure } from '../domain/types'

/**
 * Signs this browser in with an address and password. Every refusal is the same failure, whichever
 * check failed (no enumeration); only the store failing on its side is a server error, and logged.
 */
export function signInWithPassword(
  accounts: AccountStore,
  values: SignInValues,
): Promise<ActionResult<SignInFailure>> {
  return runAction<SignInFailure>(
    'Sign-in',
    async () =>
      (await accounts.signIn(values)) === 'signed-in'
        ? { ok: true }
        : { ok: false, failure: 'wrong-credentials' },
    serverError,
  )
}
