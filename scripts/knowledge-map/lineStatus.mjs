/**
 * The status of a line on the map (decision 0026 section 4): `allowed`; `to-remove` when an import or
 * a field it stands for breaks a new dependency rule (#1696); `to-build` when it is a target line that
 * does not exist yet (#1707). A line merged from many keeps every rule (in the record's order) and
 * every file (sorted) once.
 */
import { byRuleOrder } from '../architecture/model.mjs'

/** The rules and files of the lines merged into one, each once. */
export const joinRules = (a = {}, b = {}) => ({
  rules: [...new Set([...(a.rules ?? []), ...(b.rules ?? [])])].sort(byRuleOrder),
  files: [...new Set([...(a.files ?? []), ...(b.files ?? [])])].sort(),
})

/**
 * The status fields of the lines merged into one, before `withStatus`: the rules and files of
 * `joinRules`, and `planned` only when every line merged is planned (one real import makes it real).
 * With one line, its own.
 */
export const joinStatus = (a = {}, b = a) => ({
  ...joinRules(a, b),
  planned: a.planned === true && b.planned === true,
})

/** A merged line with its status: `to-remove` with its `rules` and `files`, else `to-build` or `allowed`. */
export const withStatus = ({ rules, files, planned, ...line }) => {
  if (rules.length > 0) return { ...line, status: 'to-remove', rules, files }
  return { ...line, status: planned ? 'to-build' : 'allowed' }
}
