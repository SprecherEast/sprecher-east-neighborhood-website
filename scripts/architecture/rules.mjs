// Dependency rules of decision record 0026, section 2, in the record's order. Each new rule carries
// its matcher (`match`, from matchers.mjs): how the scanner sees a connection that breaks it.

import { MATCHERS } from './matchers.mjs'
import { DATA_RULES } from './rules-data.mjs'
import { GROUPS_RULES } from './rules-groups.mjs'
import { LAYERS_RULES } from './rules-layers.mjs'

export { markOf } from './rule.mjs'
export { FACT, fileFact, importFact } from './matchers.mjs'

export const RULES = [...GROUPS_RULES, ...LAYERS_RULES, ...DATA_RULES].map((r) =>
  MATCHERS[r.id] ? { ...r, match: MATCHERS[r.id] } : r,
)

/** The new rules a fact breaks, in the record's order. */
export const rulesBroken = (fact) => RULES.filter((r) => r.match?.(fact))

const ORDER = new Map(RULES.map((r, i) => [r.id, i]))

/** Sorts rule ids in the record's order. */
export const byRuleOrder = (a, b) => ORDER.get(a) - ORDER.get(b)
