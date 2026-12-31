/**
 * Changing the links in a live item's text without rewriting it (#1943, decision 0027): a pure walk
 * over the stored rich text that changes only the link nodes whose address is named, wherever they
 * sit (a paragraph, a list, a block's own fields), and returns every other node as the same object,
 * so a save writes it back as it was. The caller applies the rules about who may ask and what it
 * saves; this decides only which nodes change.
 */

import { isNode } from './pictures'
import { isLinkNode, type Node, rewriteNodes, wordsOf } from './richTextWalk'

/**
 * One link to change: the address it has now, its current words when only the one link with those
 * words is meant (#2208), the address it gets, and optionally its new words.
 */
export type LinkReplacement = { from: string; words?: string; to: string; text?: string }

export type LinkReplacementResult = {
  content: unknown
  /** The positions in the list of replacements that matched no link, so a typo is never silent. */
  unmatched: number[]
  /** The positions of those naming one link by its words that matched several. */
  repeated: number[]
}

/** The address an editor's link node holds, unless it points at a document (`internal`). */
function addressOf(node: Node): string | null {
  if (!isLinkNode(node) || !isNode(node.fields)) return null
  const { url, linkType } = node.fields as Node
  return linkType !== 'internal' && typeof url === 'string' ? url : null
}

/** The words of a link node set to `text`, in the first text it had (so its formatting stays). */
function withWords(children: unknown, text: string): unknown[] {
  const first = Array.isArray(children) ? children.find((child) => isNode(child)) : undefined
  if (isNode(first) && first.type === 'text') return [{ ...first, text }]
  return [{ type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 }]
}

/**
 * The text with each named link changed. A link matches by its address, exactly as stored, and by
 * its words too when the replacement names them; every replacement reads the links as they were
 * before the call, so one result is never replaced again. Two kinds of link are matched: an editor
 * link node (`fields.url`, its words the node's text) and a block's link, a `linkUrl` with its
 * `linkLabel` beside it.
 */
export function replaceLinksIn(
  content: unknown,
  replacements: readonly LinkReplacement[],
): LinkReplacementResult {
  const matches = replacements.map(() => 0)
  const find = (address: string, words: unknown) => {
    const at = replacements.findIndex(
      (r) => r.from === address && (r.words === undefined || r.words === words),
    )
    if (at >= 0) matches[at] = (matches[at] ?? 0) + 1
    return replacements[at]
  }

  const changed = rewriteNodes(content, (node) => {
    let next = node
    const address = addressOf(node)
    const hit = address === null ? undefined : find(address, wordsOf(node))
    if (hit) {
      // An autolink shows its address, so without new words it shows the new address
      const words = hit.text ?? (node.type === 'autolink' ? hit.to : undefined)
      next = {
        ...next,
        fields: { ...(node.fields as Node), url: hit.to },
        ...(words === undefined ? {} : { children: withWords(node.children, words) }),
      }
    }
    const inBlock = typeof node.linkUrl === 'string' && find(node.linkUrl, node.linkLabel)
    if (inBlock) {
      next = {
        ...next,
        linkUrl: inBlock.to,
        ...(inBlock.text === undefined ? {} : { linkLabel: inBlock.text }),
      }
    }
    return next
  })
  const positions = (wrong: (count: number, r: LinkReplacement) => boolean) =>
    replacements.flatMap((r, i) => (wrong(matches[i] ?? 0, r) ? [i] : []))
  return {
    content: changed,
    unmatched: positions((count) => count === 0),
    repeated: positions((count, { words }) => words !== undefined && count > 1),
  }
}

/**
 * Every address the text links to, each once, in the order met: the same two kinds of link
 * `replaceLinksIn` changes (an editor link node's address and a block's `linkUrl`), wherever they
 * sit. A link to one of the site's own documents (`internal`) has no address and is left out; the
 * caller decides which addresses it checks (#1976).
 */
export function linksIn(content: unknown): string[] {
  const found = new Set<string>()
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!isNode(value)) return
    const address = addressOf(value)
    if (address !== null) found.add(address)
    if (typeof value.linkUrl === 'string') found.add(value.linkUrl)
    Object.values(value).forEach(walk)
  }
  walk(content)
  return [...found]
}

/** A link to one of the site's own documents, as stored: `null` for a part it doesn't name. */
export type DocumentLink = { collection: string | null; id: string | null }

/** The document an internal link node names, as stored (an id, or the document read with it). */
function documentOf(node: Node): DocumentLink | null {
  if (!isLinkNode(node) || !isNode(node.fields)) return null
  const { linkType, doc } = node.fields as Node
  if (linkType !== 'internal') return null
  const named = isNode(doc) ? doc : {}
  const value = isNode(named.value) ? named.value.id : named.value
  const id = typeof value === 'number' || typeof value === 'string' ? String(value) : null
  const collection = typeof named.relationTo === 'string' ? named.relationTo : null
  return id === null || collection === null ? { collection: null, id: null } : { collection, id }
}

/**
 * Every document of the site the text links to (an editor link node of type `internal`), each
 * once, in the order met; a link that names no document is given once with no collection or id,
 * so a caller can't take it for one that resolves (#1976).
 */
export function internalLinksIn(content: unknown): DocumentLink[] {
  const found = new Map<string, DocumentLink>()
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!isNode(value)) return
    const named = documentOf(value)
    if (named !== null) found.set(`${named.collection}:${named.id}`, named)
    Object.values(value).forEach(walk)
  }
  walk(content)
  return [...found.values()]
}
