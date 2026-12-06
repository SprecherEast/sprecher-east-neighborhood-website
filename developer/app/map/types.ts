/** The graph file the scanner writes (scripts/knowledge-map/graph.mjs), as the map reads it. */
export type MapField = {
  name: string
  type: string
  required: boolean
  detail: string
  notes: string[]
}

export type MapNode = {
  id: string
  type: string
  name: string
  summary: string
  /** The repository-relative file or folder that opens it */
  path: string
  /** The module or area the node belongs to; empty for the roots */
  module: string
  /** The key of the architecture group the node belongs to (decision 0026, 1.2); empty only for the site and the groups */
  group: string
  aliases: string[]
  fields: MapField[]
  facts: { label: string; value: string }[]
  watchOuts: string[]
  links: string[]
  /** A group node's place in the architecture model (decision 0026, 1.2), which the map draws the groups in; only group nodes have one */
  rank?: number
  /** A library whose package family the dependency rules keep in the adapter layers (Payload): never the foundation */
  adapterOnly?: boolean
}

export type MapEdge = {
  from: string
  to: string
  type: string
  layer: string
  count: number
  via: string[]
  /** `allowed`, `to-remove` (breaks a dependency rule) or `to-build` (a target line not in code yet) */
  status?: string
}

export type MapLayer = { key: string; label: string; what: string }

export type MapGraph = {
  version: number
  repository: { owner: string; name: string }
  layers: MapLayer[]
  nodeTypes: Record<string, { group: string; what: string }>
  edgeTypes: Record<string, { what: string; layers: string[] }>
  nodes: MapNode[]
  edges: MapEdge[]
  gaps: { kind: string; node: string; message: string }[]
}
