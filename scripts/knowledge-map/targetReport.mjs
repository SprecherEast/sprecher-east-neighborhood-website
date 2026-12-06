/**
 * The to-build layer as a few plain lines (#1707): how many ports, how many of their lines exist, and
 * how many to-remove findings a port replaces, against those whose replacement changes code without
 * a port (a move, our own type, a generator change). Then each area's ports with the findings each
 * replaces. Printed by the CLI and written into the catalog.
 */
import { areaNameOf, plural } from './findingsReport.mjs'

/** The report's lines: a total, then the ports by area. */
export function targetReport({ targets, findings, edges }) {
  if (targets.length === 0) return ['To build: none']
  const ports = new Set(targets.map((t) => t.id))
  const lines = edges.filter((e) => ports.has(e.to) && e.type !== 'contains')
  const planned = lines.filter((e) => e.status === 'to-build').length
  const replaced = findings.filter((f) => f.resolvedBy.length > 0).length
  const rest = findings.length - replaced
  const exist = targets.filter((t) => t.exists).length
  const byArea = new Map()
  for (const t of targets) byArea.set(areaNameOf(t), [...(byArea.get(areaNameOf(t)) ?? []), t])
  const areas = [...byArea]
    .map(([name, own]) => [name, own.reduce((sum, t) => sum + t.findings, 0), own])
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
    .map(([name, , own]) => {
      const each = [...own].sort((a, b) => b.findings - a.findings || (a.name < b.name ? -1 : 1))
      return `${name}: ${each.map((t) => `${t.name} ${t.findings}`).join(', ')}`
    })
  return [
    `To build: ${plural(targets.length, 'port')} (${plural(exist, 'exists', 'exist')}), ${plural(planned, 'line')} to build and ${lines.length - planned} real; ports replace ${replaced} of ${plural(findings.length, 'to-remove violation')}, the other ${rest} ${rest === 1 ? 'changes code without a port (its rule’s replacement)' : 'change code without a port (their rule’s replacement)'}`,
    `  By area: ${areas.join('; ')}`,
  ]
}
