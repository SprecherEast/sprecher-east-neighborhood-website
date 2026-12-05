/**
 * The to-remove findings as a few plain lines (#1696): how many per rule, in the record's order, and
 * how many per business area or group, largest first. What the refactoring is sized by; printed by
 * the CLI and written into the catalog.
 */
import { AREAS, GROUPS, RULES } from '../architecture/model.mjs'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const areaName = new Map(AREAS.map((a) => [a.folder, a.name]))
const groupName = new Map(GROUPS.map((g) => [g.key, g.name]))

/** Where a finding is counted: its business area's name, else its group's. */
const placeOf = (f) =>
  (f.group === 'business' && areaName.get(f.area)) || groupName.get(f.group) || 'Elsewhere'

/** `{ key: { findings, files } }` for a key of each finding, in first-seen order. */
function tally(findings, keyOf) {
  const counts = new Map()
  for (const f of findings) {
    const entry = counts.get(keyOf(f)) ?? { findings: 0, files: new Set() }
    entry.findings += 1
    entry.files.add(f.file)
    counts.set(keyOf(f), entry)
  }
  return counts
}

const amount = ({ findings, files }) =>
  `${plural(findings, 'finding')} in ${plural(files.size, 'file')}`

/** The report's lines: a total, one line per rule with findings, and one line by area. */
export function findingsReport(findings) {
  if (findings.length === 0) return ['To remove: none']
  const files = new Set(findings.map((f) => f.file))
  const byRule = tally(findings, (f) => f.rule)
  const rules = RULES.filter((r) => byRule.has(r.id)).map(
    (r) =>
      `  ${r.id} (${findings.find((f) => f.rule === r.id).mark}) ${amount(byRule.get(r.id))}: ${r.title}`,
  )
  const areas = [...tally(findings, placeOf)]
    .sort(([a, x], [b, y]) => y.findings - x.findings || (a < b ? -1 : 1))
    .map(([name, entry]) => `${name} ${entry.findings} in ${plural(entry.files.size, 'file')}`)
  return [
    `To remove: ${plural(findings.length, 'finding')} in ${plural(files.size, 'file')}`,
    ...rules,
    `  By area: ${areas.join('; ')}`,
  ]
}
