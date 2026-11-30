import type { MapModel } from './model'
import type { MapGraph } from './types'

const encodePath = (path: string) =>
  path
    .split('/')
    .map((part) => encodeURIComponent(part).replace(/%28/g, '(').replace(/%29/g, ')'))
    .join('/')

/** The repository page of a file (`blob`) or folder (`tree`) on the main branch. A name with a dot is a file. */
export function githubUrl(repository: MapGraph['repository'], path: string): string {
  const last = path.split('/').at(-1) ?? ''
  const kind = last.includes('.') ? 'blob' : 'tree'
  return `https://github.com/${repository.owner}/${repository.name}/${kind}/main/${encodePath(path)}`
}

/** A VS Code link to the file in the reader's own checkout, or null until they have saved the folder. */
export function editorUrl(checkout: string, path: string): string | null {
  const folder = checkout.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  if (folder === '') return null
  // each part of the path is encoded; a Windows drive (`C:`) stays as it is
  const encode = (text: string) =>
    text
      .split('/')
      .map((part) => (/^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)))
      .join('/')
  return `vscode://file/${encode(folder.replace(/^\//, ''))}/${encode(path)}`
}

export type Connection = { edge: number; other: number }
export type Connections = {
  parent: number
  children: number[]
  /** Relationships that start at the node */
  uses: Connection[]
  /** Relationships that end at the node */
  usedBy: Connection[]
}

/** The node's place in the tree and its other relationships, split by which way they point. */
export function connections(model: MapModel, node: number): Connections {
  const uses: Connection[] = []
  const usedBy: Connection[] = []
  for (const edgeIndex of model.incident[node]) {
    const edge = model.edges[edgeIndex]
    if (edge.type === 'contains') continue
    if (edge.from === node) uses.push({ edge: edgeIndex, other: edge.to })
    else usedBy.push({ edge: edgeIndex, other: edge.from })
  }
  return { parent: model.parent[node], children: model.children[node], uses, usedBy }
}

/** The note that describes a node (the node itself, for a note), or -1. */
export function noteNode(model: MapModel, node: number): number {
  if (model.nodes[node].type === 'note') return node
  for (const edgeIndex of model.incident[node]) {
    const edge = model.edges[edgeIndex]
    if (edge.type === 'documents' && edge.to === node && model.nodes[edge.from].type === 'note')
      return edge.from
  }
  return -1
}

/** Connections grouped by the layer of their relationship, in the order the graph lists its layers. */
export function groupByLayer(
  model: MapModel,
  list: readonly Connection[],
): { layer: string; items: Connection[] }[] {
  const order = model.graph.layers.map((l) => l.key)
  const groups = new Map<string, Connection[]>()
  for (const item of list) {
    const layer = model.edges[item.edge].layer
    groups.set(layer, [...(groups.get(layer) ?? []), item])
  }
  return [...groups]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([layer, items]) => ({
      layer,
      items: items.sort((a, b) =>
        model.nodes[a.other].name.localeCompare(model.nodes[b.other].name),
      ),
    }))
}

/** The content type a relationship field points at: its detail reads "→ name" (or "→ a, b"). -1 if none is a node. */
export function fieldTarget(model: MapModel, detail: string): number {
  if (!detail.startsWith('→')) return -1
  for (const name of detail
    .slice(1)
    .split(',')
    .map((part) => part.trim())) {
    for (const type of ['collection', 'global']) {
      const found = model.index.get(`${type}:${name}`)
      if (found !== undefined) return found
    }
  }
  return -1
}
