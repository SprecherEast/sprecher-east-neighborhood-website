import type { ActionResult } from '@/platform/lib'

/**
 * Runs one account action from the browser and turns every way it can end into one outcome:
 * `success` when it worked, its fixed failure code otherwise, and `offline` when the request got no
 * answer. Nothing the server says is passed on as text. Shared by removing a passkey and
 * disconnecting Google (#1353).
 */
export async function accountActionOutcome<Failure extends string, Success extends string>(
  send: () => Promise<ActionResult<Failure>>,
  success: Success,
): Promise<Success | Failure | 'offline'> {
  try {
    const result = await send()
    return result.ok ? success : result.failure
  } catch {
    return 'offline'
  }
}
