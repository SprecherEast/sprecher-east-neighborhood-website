/**
 * The to-build layer (#1707, decision 0026 3.3 steps 5 and 6): the target ports of the architecture
 * model (`ports.mjs`) as nodes, the lines that will join them (`uses`, `implements`, `binds`), and on
 * each to-remove finding the ports that replace it. A line is to build until the port exists in code
 * and the line's import does; then it is a real line. A finding stays to remove until its own import
 * is gone, whatever ports exist (step 6). Pure.
 */
import path from 'node:path'

import { byRuleOrder, classify, portInstances, selects } from '../architecture/model.mjs'
import { areaNameOf, plural } from './findingsReport.mjs'
import { makeEdge, makeNode, nodeId } from './graph.mjs'
import { groupNodeId } from './groups.mjs'

const isFile = (p) => /\.[a-z]+$/.test(path.posix.basename(p))
// a folder is asked about through a file inside it that is no entry file, so an area's own folder
// stands for the area, not for its entry files
const probeOf = (p) => (isFile(p) ? p : `${p}/_.ts`)
const under = (file, p) => file === p || file.startsWith(`${p}/`)

/** The node that stands for a path: its layer, else its area, else its group's node, else null. */
const nodeFinder =
  ({ layerIdOf, ownerOf }) =>
  (p) => {
    const probe = probeOf(p)
    const group = classify(probe).group
    return layerIdOf(probe) ?? ownerOf(probe)?.id ?? (group ? groupNodeId(group) : null)
  }

/** Whether a file under one of `paths` imports the port's file, directly or through a barrel beside it. */
const importerOf = ({ sources, read }) => {
  const reaches = (resolved, file) =>
    resolved === file ||
    (resolved?.endsWith('/index.ts') &&
      path.posix.dirname(resolved) === path.posix.dirname(file) &&
      read(resolved).includes(`'./${path.posix.basename(file).replace(/\.tsx?$/, '')}'`))
  return (paths, file) =>
    sources.some(
      (s) =>
        paths.some((p) => under(s.file, p)) && s.imports.some((i) => reaches(i.resolved, file)),
    )
}

/**
 * The path that uses a port in place of a finding: its file, or its area's folder when the file is
 * outside the area (a generated page that a plugin-made content type is read from).
 */
const userOf = (f) =>
  f.group === 'business' && !f.file.startsWith(`src/modules/${f.area}/`)
    ? `src/modules/${f.area}`
    : f.file

/** The group a port sits in: Business areas for an area's port, else its home's. */
const groupOf = (port) => (port.area ? 'business' : classify(probeOf(port.home)).group)

const countRules = (findings) => {
  const rules = {}
  for (const f of [...findings].sort((a, b) => byRuleOrder(a.rule, b.rule)))
    rules[f.rule] = (rules[f.rule] ?? 0) + 1
  return rules
}

function portNode(port, nodePath, resolved, exists) {
  const replaces =
    port.replaces.length > 0
      ? `3.1 items ${port.replaces.join(', ')}`
      : port.source
        ? `New, from ${port.source}`
        : 'Already right'
  return makeNode({
    id: port.id,
    type: 'port',
    name: port.area
      ? `${areaNameOf({ group: 'business', area: port.area })}: ${port.label}`
      : port.label,
    summary: `${exists ? 'A port in code' : 'A port to build'} (decision 0026 3.2). Used by: ${port.usedBy.text}. Implemented by: ${port.implementedBy.text}.`,
    path: nodePath,
    module: port.area ? nodeId('module', port.area) : '',
    facts: [
      { label: 'Status', value: exists ? 'Exists' : 'To build' },
      { label: 'Lives in', value: port.file ?? port.home },
      { label: 'Replaces', value: replaces },
      { label: 'Resolves', value: plural(resolved.length, 'to-remove violation') },
    ],
  })
}

/**
 * `{ nodes, edges, targets, findings, errors }`. `findings` are the to-remove findings, each with
 * `resolvedBy` (port ids); `targets` one entry per port drawn. `exists(path)` says whether a file or
 * folder is in the repository; `ownerOf` and `layerIdOf` are the areas' and the layers'.
 */
export function buildTargets({ findings, sources, read, exists, ownerOf, layerIdOf, ports }) {
  const nodeAt = nodeFinder({ layerIdOf, ownerOf })
  const imports = importerOf({ sources, read })
  const drawn = (ports ?? portInstances())
    .map((port) => ({
      port,
      nodePath: [port.file, port.home, port.area && `src/modules/${port.area}`].find(
        (p) => p && exists(p),
      ),
    }))
    .filter(({ nodePath }) => nodePath)

  const resolvedBy = new Map(findings.map((f) => [f, []]))
  const nodes = []
  const edges = []
  const targets = []
  for (const { port, nodePath } of drawn) {
    const resolved = findings.filter((f) => selects(port, f))
    for (const f of resolved) resolvedBy.get(f).push(port.id)
    const real = Boolean(port.file && exists(port.file))
    const line = (from, type, paths) => {
      const at = nodeAt(from)
      if (!at || at === port.id) return
      const planned = !(real && imports(paths, port.file))
      edges.push(makeEdge({ from: at, to: port.id, type, planned }))
    }
    // the areas a kernel port's `{area}` stands for: those of the findings it resolves
    const areas = [...new Set(resolved.filter((f) => f.group === 'business').map((f) => f.area))]
    const expand = (list) =>
      list.flatMap((p) =>
        p.includes('{area}') ? areas.map((a) => p.replaceAll('{area}', a)) : [p],
      )
    const users = [...port.usedBy.paths, ...(port.usedBy.fromFindings ? resolved.map(userOf) : [])]
    for (const p of new Set(users)) line(p, 'uses', [p])
    for (const p of port.implementedBy.paths) line(p, 'implements', [p])
    for (const p of expand(port.boundIn)) line(p, 'binds', [p])
    nodes.push(portNode(port, nodePath, resolved, real))
    edges.push(makeEdge({ from: nodeAt(nodePath), to: port.id, type: 'contains' }))
    targets.push({
      id: port.id,
      key: port.key,
      name: port.label,
      area: port.area,
      group: groupOf(port),
      file: port.file,
      exists: real,
      replaces: port.replaces,
      findings: resolved.length,
      locations: new Set(resolved.map((f) => f.location)).size,
      rules: countRules(resolved),
    })
  }
  const errors = findings
    .filter((f) => resolvedBy.get(f).length === 0 && !f.replacement)
    .map((f) => ({
      rule: 'FINDING-NO-REPLACEMENT',
      node: f.file,
      message: `${f.rule} on ${f.target} has no port and no replacement: give the rule one (decision 0026 3.3, step 5)`,
    }))
  return {
    nodes,
    edges,
    targets,
    findings: findings.map((f) => ({ ...f, resolvedBy: resolvedBy.get(f) })),
    errors,
  }
}
