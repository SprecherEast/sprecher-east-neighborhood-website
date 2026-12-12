import { kindOf } from './kinds'
import type { MapModel } from './model'

const SENTENCE_KINDS = new Set(['rule', 'doc'])

export type SearchMatch = 'name' | 'alias' | 'path' | 'field' | 'fact' | 'type'
export type SearchResult = { node: number; matched: SearchMatch }

/** Lower is better. A match on a name beats one on an alias, a path, a field name and then a fact. */
const RANK: Record<SearchMatch, number> = { name: 0, alias: 1, field: 2, path: 3, fact: 4, type: 5 }

/**
 * Finds nodes whose name, alias, path, field name or detail, fact (a route, an address) or type contains
 * every word of the query. Exact names first, then names that start with the query, then the rest.
 */
export function searchNodes(
  model: MapModel,
  query: string,
  limit = 50,
  /** Nodes left out of the results: those the map does not draw on their own */
  skip: (node: number) => boolean = () => false,
): SearchResult[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const scored: { node: number; matched: SearchMatch; score: number }[] = []
  model.nodes.forEach((node, i) => {
    if (skip(i)) return
    const haystacks: [SearchMatch, string][] = [
      ['name', node.name.toLowerCase()],
      ['alias', node.aliases.join('\n').toLowerCase()],
      ['path', node.path.toLowerCase()],
      [
        'field',
        node.fields
          .map((f) => `${f.name} ${f.detail}`)
          .join('\n')
          .toLowerCase(),
      ],
      [
        'fact',
        node.facts
          .map((f) => f.value)
          .join('\n')
          .toLowerCase(),
      ],
      ['type', node.type.toLowerCase()],
    ]
    const best = new Map<string, SearchMatch>()
    for (const word of words) {
      const hit = haystacks.find(([, text]) => text.includes(word))
      if (!hit) return
      best.set(word, hit[0])
    }
    const matched = [...best.values()].sort((a, b) => RANK[a] - RANK[b])[0]
    const name = node.name.toLowerCase()
    const phrase = words.join(' ')
    const atWord = new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    const bonus =
      name === phrase ? 0 : name.startsWith(phrase) ? 0.3 : atWord.test(name) ? 0.5 : 0.6
    // a rule or a note is named by a sentence: on an equal match a part named by its own name comes first
    const sentence = SENTENCE_KINDS.has(kindOf(node.type).key) ? 0.05 : 0
    scored.push({
      node: i,
      matched,
      score: RANK[matched] + (matched === 'name' ? bonus : 0.9) + sentence,
    })
  })
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      model.nodes[a.node].name.length - model.nodes[b.node].name.length ||
      model.nodes[a.node].name.localeCompare(model.nodes[b.node].name),
  )
  return scored.slice(0, limit).map(({ node, matched }) => ({ node, matched }))
}
