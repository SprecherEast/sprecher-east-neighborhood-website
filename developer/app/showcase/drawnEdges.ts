/** Whether an element draws something of its own, and is not only a box around others. */
function draws(element: Element, style: CSSStyleDeclaration): boolean {
  if (element.matches('img, svg, video, canvas, input, textarea, select, progress')) return true
  const { backgroundColor, backgroundImage, borderTopWidth, borderTopStyle, boxShadow } = style
  const filled = backgroundColor !== '' && !/^(transparent|rgba\(.*, 0\))$/.test(backgroundColor)
  const lined = parseFloat(borderTopWidth) > 0 && !/^(none|hidden|)$/.test(borderTopStyle)
  return (
    filled ||
    lined ||
    (backgroundImage !== '' && backgroundImage !== 'none') ||
    (boxShadow !== '' && boxShadow !== 'none')
  )
}

/** The rectangles of the text directly inside an element, line by line. */
function textRects(element: Element): DOMRect[] {
  return [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())
    .flatMap((node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return [...range.getClientRects()]
    })
}

export type Edges = { left: number; right: number }

const within = ({ left, right }: Edges, limits: Edges): Edges => ({
  left: Math.max(left, limits.left),
  right: Math.min(right, limits.right),
})

/** What an element and all in it draw, inside the limits of the boxes around it that cut off what sticks out. */
function drawnIn(element: Element, limits: Edges): Edges[] {
  // `checkVisibility` is false inside a closed `<details>`, whose content still has a size
  if (element.matches('.sr-only') || element.checkVisibility?.() === false) return []
  const style = getComputedStyle(element)
  const box = element.getBoundingClientRect()
  // A box that scrolls hides nothing for good: what is in it counts, so a wide table is shown whole
  const inside = /^(hidden|clip)$/.test(style.overflowX) ? within(box, limits) : limits
  return [
    ...(draws(element, style) ? [within(box, limits)] : []),
    ...textRects(element).map((rect) => within(rect, inside)),
    ...[...element.children].flatMap((child) => drawnIn(child, inside)),
  ]
}

/**
 * The left and right edges of what an example draws, on the screen: its text, pictures, controls and anything with a
 * fill or a line, and not the empty boxes around them. What the example itself cuts off (the end of a long name), what
 * is closed and words for screen readers only don't count. Null when it draws nothing.
 */
export function drawnEdges(example: Element): Edges | null {
  const seen = [...example.children]
    .flatMap((child) => drawnIn(child, { left: -Infinity, right: Infinity }))
    .filter(({ left, right }) => right - left > 1)
  if (seen.length === 0) return null
  return {
    left: Math.min(...seen.map(({ left }) => left)),
    right: Math.max(...seen.map(({ right }) => right)),
  }
}
