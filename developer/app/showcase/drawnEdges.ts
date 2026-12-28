/** Whether an element draws something of its own, and is not only a box around others. */
function draws(element: Element): boolean {
  if (element.matches('img, svg, video, canvas, input, textarea, select, progress')) return true
  const { backgroundColor, backgroundImage, borderTopWidth, borderTopStyle, boxShadow } =
    getComputedStyle(element)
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

/**
 * The left and right edges of what an example draws, on the screen: its text, pictures, controls and anything with a
 * fill or a line, and not the empty boxes around them. Words for screen readers only, which stand in a box of a pixel,
 * don't count. Null when it draws nothing.
 */
export function drawnEdges(example: Element): { left: number; right: number } | null {
  const rects = [...example.querySelectorAll('*')].flatMap((element) => {
    const own = element.getBoundingClientRect()
    if (element.matches('.sr-only, .sr-only *')) return []
    return draws(element) ? [own, ...textRects(element)] : textRects(element)
  })
  const seen = rects.filter((rect) => rect.width > 1)
  if (seen.length === 0) return null
  return {
    left: Math.min(...seen.map((rect) => rect.left)),
    right: Math.max(...seen.map((rect) => rect.right)),
  }
}
