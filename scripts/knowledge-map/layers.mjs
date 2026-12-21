/**
 * The layers inside each business area as nodes (#1706, decision 0026 1.4): the five layer
 * folders, the entry files and the address file, each contained by its area. A layer is made only
 * where the area has source in it. The layer of a file comes from `classify` and `LAYERS` of the
 * architecture model, never a second list. Pure.
 */
import { ADDRESS_FILE, AREAS, LAYERS, classify } from '../architecture/model.mjs'
import { makeEdge, makeNode, nodeId } from './graph.mjs'
import { isSourceFile } from './sourceImports.mjs'

const ENTRY = 'entry'
const ADDRESS = 'address'
const MODULE_PREFIX = 'module:'
const areaName = (folder) => AREAS.find((area) => area.folder === folder)?.name ?? folder

/**
 * The layer key of a `classify` layer: the folder name, `address` for the address file, which is no
 * entry file (rule L11, #1981), or `entry` for the four entry files.
 */
const keyOf = (layer) => {
  if (layer.endsWith('/')) return layer.slice(0, -1)
  return layer === ADDRESS_FILE ? ADDRESS : ENTRY
}

/** `{ nodes, edges, layerIdOf }`: `layerIdOf(file)` is the id of the layer node holding a file, or null. */
export function buildLayers({ files, ownerOf }) {
  const layerOfFile = (file) => {
    const top = ownerOf(file)?.top
    const layer = classify(file).layer
    if (!top?.startsWith(MODULE_PREFIX) || !layer) return null
    return nodeId('layer', `${top.slice(MODULE_PREFIX.length)}/${keyOf(layer)}`)
  }
  const held = new Map()
  for (const file of files.filter(isSourceFile)) {
    const id = layerOfFile(file)
    if (id) held.set(id, [...(held.get(id) ?? []), file])
  }
  // only a layer that holds source has a node: a file of a test-only layer is in none
  const layerIdOf = (file) => {
    const id = layerOfFile(file)
    return id && held.has(id) ? id : null
  }
  const nodes = []
  const edges = []
  for (const id of [...held.keys()].sort()) {
    const [folder, key] = id.slice('layer:'.length).split('/')
    const entry = key === ENTRY
    // A layer folder or the address file
    const layer = entry ? null : LAYERS.find((l) => keyOf(l.folder) === key)
    const name = entry ? 'Entry files' : layer.name
    const area = areaName(folder)
    nodes.push(
      makeNode({
        id,
        type: 'layer',
        name: `${area}: ${name}`,
        summary: entry
          ? `The entry files of the ${area} area: what code outside it may import.`
          : `${name} of the ${area} area.`,
        path: entry
          ? `src/modules/${folder}`
          : `src/modules/${folder}/${layer.folder.replace(/\/$/, '')}`,
        module: nodeId('module', folder),
        facts: [
          { label: 'Files', value: String(held.get(id).length) },
          {
            label: 'Role',
            value: (entry ? LAYERS.filter((l) => keyOf(l.folder) === ENTRY) : [layer])
              .map((l) => l.role)
              .filter((role, at, all) => all.indexOf(role) === at)
              .join(', '),
          },
        ],
      }),
    )
    edges.push(makeEdge({ from: nodeId('module', folder), to: id, type: 'contains' }))
  }
  return { nodes, edges, layerIdOf }
}

/**
 * The parts with each part of a business area that sits in a layer's folder (or is one of the entry files)
 * held by that layer, not by the area: the layer is where the area keeps it, and one parent each stays true.
 * A part with no such file stays with its area. `layerIdOf` is the one `buildLayers` gives.
 */
export function placeInLayers(parts, layerIdOf) {
  const layerOfPart = new Map()
  for (const { id, type, path } of parts.flatMap((part) => part.nodes)) {
    if (type === 'layer') continue
    const layer = layerIdOf(path) ?? layerIdOf(`${path}/`)
    if (layer) layerOfPart.set(id, layer)
  }
  return parts.map((part) => ({
    ...part,
    edges: part.edges.map((edge) => {
      const layer = edge.type === 'contains' ? layerOfPart.get(edge.to) : undefined
      return layer && edge.from.startsWith(MODULE_PREFIX) ? { ...edge, from: layer } : edge
    }),
  }))
}
