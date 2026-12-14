import type { ItemId } from '@/platform/lib'
import { toStoredId } from '@/platform/payload/storedId'

/** A tool's answer: one line of JSON the agent can read. */
export const toToolAnswer = (result: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(result) }],
})

/** A stored item's id as a tool's answer gives it: a number. */
export function answerId(id: ItemId): number {
  const stored = toStoredId(id)
  if (stored === null) throw new Error('The store answered an id it never gives.')
  return stored
}
