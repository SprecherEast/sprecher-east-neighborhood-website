import type { ViewNode } from './view'

/** The size of a name in the depth view on screen, in CSS pixels, whatever the zoom. */
export const FONT_PX = { root: 15, module: 14, cluster: 12.5, part: 11, group: 10.5 }

/** The size of a node's name on screen, by its level. */
export const fontPx = (node: ViewNode) => FONT_PX[node.level]

/** The longest a part's name runs on the depth view before it is cut with an ellipsis (a rule's name is a sentence). */
export const NAME_CHARS = 30

/** The text of a node's name in the depth view: its name alone, a long one cut short. */
export const labelText = (node: ViewNode) =>
  node.level === 'part' && node.label.length > NAME_CHARS
    ? `${node.label.slice(0, NAME_CHARS - 1).trimEnd()}…`
    : node.label
