/**
 * The to-remove findings as a few plain lines (#1696): how many per rule, in the record's order, and
 * how many per business area or group, largest first. What the refactoring is sized by; printed by
 * the CLI and written into the catalog. A place (one import, call or field) can break several rules,
 * so rule breaks and distinct places are given side by side. Two parts are named apart, so a total
 * does not hide them: findings in generated files (one generator change fixes them) and imports of a
 * build guard (L3 counts `server-only`, which phase three takes out of use cases).
 */
import { AREAS, BUILD_GUARDS, CONTENT_BASE, GROUPS, RULES } from '../architecture/model.mjs'

/** `1 file`, `2 files`; `many` for a plural that is not the word plus s. */
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
const areaName = new Map([
  ...AREAS.map((a) => [a.folder, a.name]),
  [CONTENT_BASE.key, CONTENT_BASE.name],
])
const groupName = new Map(GROUPS.map((g) => [g.key, g.name]))

/** Where a finding (or a port) is counted: its business area's name, else its group's. */
export const placeOf = (f) =>
  (f.group === 'business' && areaName.get(f.area)) || groupName.get(f.group) || 'Elsewhere'

/** Breaks, distinct places and files of a set of findings. */
function measure(findings) {
  return {
    breaks: findings.length,
    places: new Set(findings.map((f) => f.place)).size,
    files: new Set(findings.map((f) => f.file)).size,
  }
}

const amount = ({ breaks, places, files }) =>
  `${plural(breaks, 'break')} at ${plural(places, 'place')} in ${plural(files, 'file')}`

/** The parts named apart, as a parenthesis, or '' when there are none. */
function apart(findings) {
  const generated = findings.filter((f) => f.generated).length
  const guards = findings.filter((f) => BUILD_GUARDS.includes(f.target)).length
  const parts = [
    generated && `${generated} in generated files`,
    guards && `${guards} on the build guard ${BUILD_GUARDS.map((g) => `\`${g}\``).join(', ')}`,
  ].filter(Boolean)
  return parts.length > 0 ? ` (${parts.join('; ')})` : ''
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
    return `  ${r.id} (${own[0].mark}) ${amount(measure(own))}${apart(own)}: ${r.title}`
  })
  const areas = [...grouped(findings, placeOf)]
    .map(([name, own]) => [name, measure(own), apart(own)])
    .sort(([a, x], [b, y]) => y.breaks - x.breaks || (a < b ? -1 : 1))
    .map(([name, m, note]) => `${name} ${amount(m)}${note}`)
  return [
    `To remove: ${amount(measure(findings))}${apart(findings)}`,
    ...rules,
    `  By area: ${areas.join('; ')}`,
  ]
}
