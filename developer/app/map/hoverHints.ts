import { connections } from './links'
import type { MapModel } from './model'
import type { ViewNode } from './view'

const WHAT_IS_INSIDE: Record<ViewNode['level'], string> = {
  root: 'domain',
  module: 'area',
  cluster: 'part',
  part: 'part',
}

const counted = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * The short hints the hover card shows under the summary. A group (the root, a domain or an area): how many are
 * inside and how to open and close it. A part: how many links it has, fields, watch-outs and users (the parts that use
 * it), each only when it has any.
 */
export function hoverHints(model: MapModel, node: ViewNode): string[] {
  if (node.part < 0)
    return [
      `${counted(node.size, WHAT_IS_INSIDE[node.level])} inside`,
      'Click to open, double-click to close',
    ]
  const links = connections(model, node.part)
  const mapNode = model.nodes[node.part]
  return [
    [links.uses.length + links.usedBy.length, 'link'],
    [mapNode.fields.length, 'field'],
    [mapNode.watchOuts.length, 'watch-out'],
    [links.usedBy.length, 'user'],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, word]) => counted(n as number, word as string))
}
