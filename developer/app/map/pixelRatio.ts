/** The most device pixels per CSS pixel the map draws at: more costs time and battery on a phone and is hard to see. */
export const MAX_PIXEL_RATIO = 2

/** The device pixel ratio to draw at, from the screen's own. */
export function cappedRatio(device: number | undefined): number {
  if (!device || device < 1) return 1
  return Math.min(device, MAX_PIXEL_RATIO)
}

/**
 * Caps the pixel ratio the 2D graph library reads (`window.devicePixelRatio`, which it offers no setting for) while
 * the map is on screen. The property is replaceable by the CSSOM View standard; deleting the page's own value
 * restores the browser's. Returns the undo.
 */
export function capWindowPixelRatio(win: Window): () => void {
  const device = win.devicePixelRatio
  if (cappedRatio(device) === device) return () => undefined
  try {
    Object.defineProperty(win, 'devicePixelRatio', {
      configurable: true,
      get: () => cappedRatio(device),
    })
  } catch {
    // a browser that will not let it be replaced draws at its own ratio
    return () => undefined
  }
  return () => {
    delete (win as { devicePixelRatio?: number }).devicePixelRatio
  }
}
