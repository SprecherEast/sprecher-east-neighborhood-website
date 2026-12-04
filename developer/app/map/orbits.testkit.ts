import type { Level, ViewNode } from './view'

/** A small drill-down for the orbit tests: three domains, two areas under the first and two parts in one. */
export const n = (id: string, level: Level, module = '', cluster = ''): ViewNode => ({
  id,
  level,
  part: level === 'part' ? 1 : -1,
  cluster,
  module,
  group: id,
  label: id,
  kind: 'area',
  tone: 0,
  size: 1,
  collapsed: false,
  radius: 6,
})
export const nodes = [
  n('root', 'root'),
  n('m:a', 'module', 'a'),
  n('m:b', 'module', 'b'),
  n('m:c', 'module', 'c'),
  n('c:x', 'cluster', 'a', 'x'),
  n('c:y', 'cluster', 'a', 'y'),
  n('p1', 'part', 'a', 'x'),
  n('p2', 'part', 'a', 'x'),
]
export const angleOf = (t: { x: number; y: number }) => Math.atan2(t.y, t.x)
