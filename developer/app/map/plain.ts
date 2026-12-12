import type { MapGraph } from './types'

/** A note's text without its markdown marks: emphasis, code ticks, link syntax and heading hashes. */
export function plainText(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*([^*\s][^*]*?)\*/g, '$1')
    .replace(/`+/g, '')
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** The graph with every name, summary, fact and watch-out as plain text, so no mark shows on the page. */
export function plainGraph(graph: MapGraph): MapGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((node) => ({
      ...node,
      name: plainText(node.name),
      summary: plainText(node.summary),
      facts: node.facts.map((fact) => ({
        label: plainText(fact.label),
        value: plainText(fact.value),
      })),
      watchOuts: node.watchOuts.map(plainText),
      fields: node.fields.map((field) => ({
        ...field,
        detail: plainText(field.detail),
        notes: field.notes.map(plainText),
      })),
    })),
  }
}
