/** How long, after the last interaction, the cosmetic animation (breathing halo, travelling light) keeps going. */
export const QUIET_MS = 4000

/** The most device pixels per CSS pixel the canvas draws at: more costs time and battery and is hard to see. */
export const MAX_PIXEL_RATIO = 2

/** Whether the cosmetic animation should draw a frame now; a still map costs nothing. */
export function cosmeticRunning(now: number, activeUntil: number, motion: boolean): boolean {
  return motion && !document.hidden && now < activeUntil
}

/** The device pixel ratio to draw at, from the screen's own. */
export function pixelRatio(device: number | undefined): number {
  if (!device || device < 1) return 1
  return Math.min(device, MAX_PIXEL_RATIO)
}
