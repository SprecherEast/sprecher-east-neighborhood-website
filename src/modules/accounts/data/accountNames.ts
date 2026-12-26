import type { PayloadRequest } from 'payload'

import { toItemId, toStoredIds } from '@/platform/payload/storedId'

import type { AccountReference } from '../domain/accountReference'
import type { AccountId } from '../domain/ids'

/**
 * The account references for `ids` (#1880): each account's id and name, read inside `req` (its
 * transaction), one account at a time as the post's hook read them before (#1880 moved the read,
 * not its shape); an account that is gone, or an id that is no stored id, is left out, and with
 * none left nothing is read. A read that fails is logged and leaves out that account alone, so
 * the others keep their names, as before. Accounts are private, so this reads past access control on purpose,
 * selects the name alone and passes on a fresh object of the id and the name, which posts show
 * publicly: no other field of an account can come back, whoever the request is for.
 */
export async function namesOfAccounts(
  ids: readonly AccountId[],
  req: PayloadRequest,
): Promise<AccountReference[]> {
  const found = await Promise.all(
    [...new Set(toStoredIds(ids))].map((id) =>
      req.payload
        .findByID({
          collection: 'users',
          id,
          depth: 0,
          // Users are private; this reads only the name, which posts show publicly
          select: { name: true },
          overrideAccess: true,
          // A missing account returns null instead of throwing inside the caller's request
          disableErrors: true,
          req,
        })
        .catch((error: unknown) => {
          req.payload.logger.error({ err: error, msg: `Could not read the name of account ${id}` })
          return null
        }),
    ),
  )
  return found.flatMap((account) =>
    account ? [{ id: toItemId(account.id), name: account.name ?? null }] : [],
  )
}
