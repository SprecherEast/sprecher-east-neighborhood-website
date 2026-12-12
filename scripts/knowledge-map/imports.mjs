/**
 * What the source imports (#1462, #1706): which layer, module or shared area builds on which, and which
 * outside packages each part uses. Read from the resolved imports of the source files given
 * (`sourceImports.mjs`). Every import is a line from the layer that holds it when it is in a business
 * area, and the area-level lines are the sums of those; a line carries its count and whether every
 * import it stands for is type-only. Pure.
 */
import {
  PURPOSE_TAXONOMY,
  UNSORTED_PURPOSE,
  isAdapterOnly,
  packagePurpose,
} from '../architecture/model.mjs'
import { makeEdge, makeNode, nodeId } from './graph.mjs'

const LIBRARIES_ID = nodeId('group', 'libraries')
const PURPOSES_FILE = 'scripts/architecture/purposes.mjs'

/**
 * The libraries, each in the cluster of its purpose (the architecture model's purposes, #1733): a cluster
 * only for a purpose some library has, and an Unsorted one, reported as a gap, for a library with none.
 */
function libraryParts(used, dependencies) {
  const nodes = []
  const edges = []
  const gaps = []
  const clusters = new Map()
  for (const name of [...used].sort()) {
    const purpose = packagePurpose(name)
    const clusterId = nodeId('group', `libraries/${purpose.key}`)
    if (!clusters.has(clusterId)) {
      clusters.set(clusterId, purpose)
      edges.push(makeEdge({ from: LIBRARIES_ID, to: clusterId, type: 'contains' }))
    }
    const id = nodeId('library', name)
    nodes.push(
      makeNode({
        id,
        type: 'library',
        name,
        summary: '',
        path: 'package.json',
        module: LIBRARIES_ID,
        facts: [{ label: 'Version', value: dependencies[name] }],
        adapterOnly: isAdapterOnly(name),
      }),
    )
    edges.push(makeEdge({ from: clusterId, to: id, type: 'contains' }))
    if (purpose === UNSORTED_PURPOSE)
      gaps.push({
        kind: 'library-unsorted',
        node: id,
        message: `${name} has no purpose: add it to one in ${PURPOSES_FILE}`,
      })
  }
  const clusterNodes = [...clusters].map(([id, purpose]) =>
    makeNode({
      id,
      type: 'group',
      name: purpose.name,
      summary:
        purpose === UNSORTED_PURPOSE
          ? `Libraries with no purpose yet: each is added to one in ${PURPOSES_FILE}.`
          : `Libraries for one job, named by its tag in ${PURPOSE_TAXONOMY.name}: ${purpose.name}.`,
      path: PURPOSES_FILE,
      module: LIBRARIES_ID,
    }),
  )
  return { nodes: [...clusterNodes, ...nodes], edges, gaps }
}

/** One kind of line, counting imports, how many of them are type-only, and the rules they break with their files. */
function lineCounter() {
  const lines = new Map()
  return {
    add(from, to, typeOnly, { rules, file }) {
      const key = `${from}\0${to}`
      const line = lines.get(key) ?? { from, to, count: 0, types: 0, rules: [], files: [] }
      line.count += 1
      if (typeOnly) line.types += 1
      if (rules.length > 0) {
        line.rules.push(...rules)
        line.files.push(file)
      }
      lines.set(key, line)
    },
    edges: () =>
      [...lines.values()].map(({ from, to, count, types, rules, files }) =>
        makeEdge({ from, to, type: 'uses', count, typeOnly: types === count, rules, files }),
      ),
  }
}

/**
 * `{ nodes, edges, gaps }`. `sources` are `{ file, imports }` from `readSourceImports`, `dependencies` the
 * runtime dependencies of package.json, `areaIds` the ids of the modules and shared areas, `layerIdOf(file)`
 * the layer node holding a file (or null), `rulesOf(file, import)` the dependency rules an import breaks
 * (`lineRulesOf` in findings.mjs), which go on every line the import adds to.
 */
export function buildImports({
  sources,
  dependencies,
  ownerOf,
  areaIds,
  siteId,
  layerIdOf,
  rulesOf = () => [],
}) {
  const lines = lineCounter()
  const used = new Set()

  for (const { file, imports } of sources) {
    const from = ownerOf(file)?.top ?? siteId
    const fromLayer = layerIdOf(file)
    // the area-level line is the sum of the layer-level ones; a file outside every area has no area line
    const line = (to, typeOnly, broken, { layerTo = to, area = true } = {}) => {
      if (area) lines.add(from, to, typeOnly, broken)
      if (fromLayer && layerTo && fromLayer !== layerTo)
        lines.add(fromLayer, layerTo, typeOnly, broken)
    }
    for (const imported of imports) {
      const { resolved, package: name, typeOnly } = imported
      const broken = { rules: rulesOf(file, imported), file }
      if (resolved) {
        const target = ownerOf(resolved)?.top
        if (!target || !areaIds.includes(target)) continue
        if (target === from)
          line(target, typeOnly, broken, { layerTo: layerIdOf(resolved), area: false })
        else if (from !== siteId)
          line(target, typeOnly, broken, { layerTo: layerIdOf(resolved) ?? target })
      } else if (name && Object.hasOwn(dependencies, name)) {
        used.add(name)
        line(nodeId('library', name), typeOnly, broken)
      }
    }
  }

  const libraries = libraryParts(used, dependencies)
  const nodes = [
    makeNode({
      id: LIBRARIES_ID,
      type: 'group',
      name: 'Libraries',
      summary: `The outside packages the source imports, grouped by purpose (${PURPOSE_TAXONOMY.name}).`,
      path: 'package.json',
      group: 'external',
    }),
    ...libraries.nodes,
  ]
  const edges = [
    makeEdge({ from: siteId, to: LIBRARIES_ID, type: 'contains' }),
    ...libraries.edges,
    ...lines.edges(),
  ]
  return { nodes, edges, gaps: libraries.gaps }
}
