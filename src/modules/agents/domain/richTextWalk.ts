/**
 * The one walk that changes a stored rich text without rewriting it (#1943, #2208), shared by
 * `replaceLinks.ts` and `replaceText.ts`.
 */

import { isNode } from './pictures'

export type Node = Record<string, unknown>

/** Whether a node is a link in the editor's text, one the editor made of an address included. */
export const isLinkNode = (node: Node): boolean => node.type === 'link' || node.type === 'autolink'

/** The words of an editor node's own text children, its formatting aside. */
export const wordsOf = (node: Node): string =>
  (Array.isArray(node.children) ? node.children : [])
    .map((child) => (isNode(child) && typeof child.text === 'string' ? child.text : ''))
    .join('')

/**
 * The text with `change` applied to every object in it, wherever it sits, each before what it
 * holds. A node `change` returns as it was, and that holds nothing changed, stays the same object,
 * so a save writes it back untouched. The input is never changed.
 */
export function rewriteNodes(content: unknown, change: (node: Node) => Node): unknown {
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      const items = value.map(walk)
      return items.some((item, i) => item !== value[i]) ? items : value
    }
    if (!isNode(value)) return value
    const changed = change(value)
    let next = changed
    for (const [key, child] of Object.entries(changed)) {
      const walked = walk(child)
      if (walked !== child) next = { ...next, [key]: walked }
    }
    return next
  }
  return walk(content)
}
