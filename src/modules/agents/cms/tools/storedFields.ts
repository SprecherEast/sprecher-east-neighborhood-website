/** A stored group field (an item's `meta`, say) as an object to spread; anything else is empty. */
export const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
