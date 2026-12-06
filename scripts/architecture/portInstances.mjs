// The ports of `ports.mjs` as the scanner draws them: one copy per area for an area's port, every
// `{area}` filled in, and `selects(port, finding)`: whether a port replaces a to-remove finding.

import { classify } from './classify.mjs'
import { PORTS } from './ports.mjs'

const fill = (text, area) => (area ? text.replaceAll('{area}', area) : text)
const fillAll = (list, area) => list.map((text) => fill(text, area))

/** One port per area for an area's port, else one: `{ id, key, area, ...row }`, paths filled in. */
export function portInstances(ports = PORTS) {
  return ports.flatMap((row) =>
    (row.areas.length > 0 ? row.areas : [null]).map((area) => ({
      ...row,
      id: area ? `port:${row.key}:${area}` : `port:${row.key}`,
      label: row.label ?? row.name,
      area,
      home: fill(row.home, area),
      file: row.file && fill(row.file, area),
      usedBy: { ...row.usedBy, paths: fillAll(row.usedBy.paths, area) },
      implementedBy: { ...row.implementedBy, paths: fillAll(row.implementedBy.paths, area) },
      boundIn: fillAll(row.boundIn, area),
    })),
  )
}

const within = (list, value) => list === undefined || list.includes(value)

/** True when one of the port's selectors takes the finding. */
export function selects(port, finding) {
  return port.resolves.some(
    (s) =>
      s.rule === finding.rule &&
      within(s.port === undefined ? undefined : [port.area], s.port) &&
      within(s.areas ?? (port.area ? [port.area] : undefined), finding.area) &&
      within(s.targets, finding.target) &&
      !(s.exceptTargets ?? []).includes(finding.target) &&
      within(s.files, finding.file) &&
      (s.targetLayer === undefined || classify(finding.target).layer === s.targetLayer),
  )
}
