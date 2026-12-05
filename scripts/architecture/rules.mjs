// Dependency rules of decision record 0026, section 2, in the record's order.

import { DATA_RULES } from './rules-data.mjs'
import { GROUPS_RULES } from './rules-groups.mjs'
import { LAYERS_RULES } from './rules-layers.mjs'

export const RULES = [...GROUPS_RULES, ...LAYERS_RULES, ...DATA_RULES]
