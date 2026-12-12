// The dependency rules the boundary lint enforces in every area (#1820, decision 0026 section 2.4):
// the enforced import rules, and the baselined ones, whose breaks of today sit in the tracked
// baseline, `eslint-suppressions.json`, which only shrinks. L7 is enforced only where it is partly
// (record 2.2), and the text and data rules (L2, L8, D2, D3) are the scan's alone: lint can't see them.

import { RULES } from './rules.mjs'

/** The ids of the rules the boundary lint enforces everywhere, in the record's order. */
export const LINT_RULES = RULES.filter(
  (r) => r.kind === 'import' && (r.status === 'enforced' || r.status === 'baselined'),
).map((r) => r.id)
