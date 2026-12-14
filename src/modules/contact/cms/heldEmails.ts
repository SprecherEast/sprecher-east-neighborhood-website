import type { HeldEmail } from '../domain/heldEmail'

/**
 * Where the form builder's email step leaves a new message's held emails in the request's
 * context (`req.context`), for the hook that runs after it, which knows the submission's id, to
 * hold them (#287).
 */
export const HELD_EMAILS = 'heldFormEmails'

/**
 * Takes the held emails the email step left in the context (anything else is none), and removes
 * them, so another submission in the same request can't pick them up.
 */
export function takeHeldEmails(context: Record<string, unknown>): HeldEmail[] {
  const value = context[HELD_EMAILS]
  context[HELD_EMAILS] = undefined
  return Array.isArray(value) ? (value as HeldEmail[]) : []
}
