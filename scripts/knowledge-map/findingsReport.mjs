/**
 * The to-remove findings as a few plain lines (#1696): how many per rule, in the record's order, and
 * how many per business area or group, largest first. What the refactoring is sized by; printed by
 * the CLI and written into the catalog. A location (one import, call or field) can violate several
 * rules, so violations and distinct locations are given side by side, with how many of them are
 * quick fixes (the build guard in business code, #1766).
 */
import { AREAS, CONTENT_BASE, GROUPS, RULES } from '../architecture/model.mjs'

/** `1 file`, `2 files`; `many` for a plural that is not the word plus s. */
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
const areaName = new Map([
  ...AREAS.map((a) => [a.folder, a.name]),
  [CONTENT_BASE.key, CONTENT_BASE.name],
])
const groupName = new Map(GROUPS.map((g) => [g.key, g.name]))

/** Where a finding (or a port) is counted: its business area's name, else its group's. */
export const areaNameOf = (f) =>
  (f.group === 'business' && areaName.get(f.area)) || groupName.get(f.group) || 'Elsewhere'

/** Violations, distinct locations and files of a set of findings. */
function measure(findings) {
  return {
    violations: findings.length,
    locations: new Set(findings.map((f) => f.location)).size,
    files: new Set(findings.map((f) => f.file)).size,
  }
}

const amount = ({ violations, locations, files }) =>
  `${plural(violations, 'violation')} at ${plural(locations, 'location')} in ${plural(files, 'file')}`

/** How many of the findings are quick fixes, as a parenthesis, or '' when none are. */
function quickFixes(findings) {
  const quick = findings.filter((f) => f.quickFix).length
  return quick > 0 ? ` (${plural(quick, 'quick fix', 'quick fixes')})` : ''
}

function grouped(findings, keyOf) {
  const groups = new Map()
  for (const f of findings) groups.set(keyOf(f), [...(groups.get(keyOf(f)) ?? []), f])
  return groups
}

/** The report's lines: a total, one line per rule with findings, and one line by area. */
export function findingsReport(findings) {
  if (findings.length === 0) return ['To remove: none']
  const byRule = grouped(findings, (f) => f.rule)
  const rules = RULES.filter((r) => byRule.has(r.id)).map((r) => {
    const own = byRule.get(r.id)
    return `  ${r.id} (${own[0].mark}) ${amount(measure(own))}${quickFixes(own)}: ${r.title}`
  })
  const areas = [...grouped(findings, areaNameOf)]
    .map(([name, own]) => [name, measure(own), quickFixes(own)])
    .sort(([a, x], [b, y]) => y.violations - x.violations || (a < b ? -1 : 1))
    .map(([name, m, note]) => `${name} ${amount(m)}${note}`)
  return [
    `To remove: ${amount(measure(findings))}${quickFixes(findings)}`,
    ...rules,
    `  By area: ${areas.join('; ')}`,
  ]
}
