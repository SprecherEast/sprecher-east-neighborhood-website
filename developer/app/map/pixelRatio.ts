/** The most device pixels per CSS pixel the map draws at: more costs time and battery on a phone and is hard to see. */
export const MAX_PIXEL_RATIO = 2

/** The device pixel ratio to draw at, from the screen's own. */
export function cappedRatio(device: number | undefined): number {
  if (!device || device < 1) return 1
  return Math.min(device, MAX_PIXEL_RATIO)
}

/**
 * Caps the pixel ratio the 2D graph library reads (`window.devicePixelRatio`, which it offers no setting for) while
 * the map is on screen, following the screen's own value as it changes (a window moved to another screen). The
 * browser's own property is saved and put back exactly by the undo: in Chromium it is an accessor on the window
 * itself, which deleting would lose for the rest of the visit. Returns the undo.
 */
export function capWindowPixelRatio(win: Window): () => void {
  const own = Object.getOwnPropertyDescriptor(win, 'devicePixelRatio')
  const device = (): number | undefined =>
    own
      ? own.get
        ? (own.get.call(win) as number)
        : (own.value as number)
      : (Reflect.get(Object.getPrototypeOf(win) as object, 'devicePixelRatio', win) as number)
  if (own && !own.configurable) return () => undefined
  if (cappedRatio(device()) === device()) return () => undefined
  try {
    Object.defineProperty(win, 'devicePixelRatio', {
      configurable: true,
      enumerable: own?.enumerable ?? true,
      get: () => cappedRatio(device()),
    })
  } catch {
    // a browser that will not let it be replaced draws at its own ratio
    return () => undefined
  }
  return () => {
    if (own) Object.defineProperty(win, 'devicePixelRatio', own)
    else delete (win as { devicePixelRatio?: number }).devicePixelRatio
  }
}
