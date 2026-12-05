/**
 * The status of a line on the map (decision 0026 section 4, #1696): `allowed`, or `to-remove` when an
 * import or a field it stands for breaks a new dependency rule. A line merged from many keeps every
 * rule (in the record's order) and every file (sorted) once.
 */
import { byRuleOrder } from '../architecture/model.mjs'

/** The rules and files of the lines merged into one, each once. */
export const joinRules = (a = {}, b = {}) => ({
  rules: [...new Set([...(a.rules ?? []), ...(b.rules ?? [])])].sort(byRuleOrder),
  files: [...new Set([...(a.files ?? []), ...(b.files ?? [])])].sort(),
})

/** The status fields of a line: `{ status }`, with `rules` and `files` when it is to remove. */
export const statusOf = ({ rules, files }) =>
  rules.length > 0 ? { status: 'to-remove', rules, files } : { status: 'allowed' }
