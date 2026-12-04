/** What moves round a part in focus: the ring turns, the glow pulses, dots run along the lit lines. All in time, all still with reduced motion. */

/** The dashes of the ring round a hovered or selected part slide this many CSS pixels a second: a slow turn. */
const RING_PX_PER_S = 7

/** One full breath of the glow, in milliseconds: slow and soft. */
export const PULSE_PERIOD_MS = 4200

/** The canvas dash offset of the ring at `now` (ms) and zoom `k`; still (0) when `animate` is false. */
export function ringDashOffset(now: number, k: number, animate: boolean): number {
  return animate ? -((now / 1000) * RING_PX_PER_S) / k : 0
}

/** Where the glow is in its breath, from 0 to 1; held at the middle when `animate` is false. */
export function pulseAt(now: number, animate: boolean): number {
  return animate ? 0.5 + 0.5 * Math.sin((now / PULSE_PERIOD_MS) * Math.PI * 2) : 0.5
}

/** One dot crosses a line in this many milliseconds: about four seconds, calm enough to follow. */
export const DOT_PERIOD_MS = 4000

/** A dot's radius on screen, in CSS pixels, at any zoom. */
export const DOT_RADIUS_PX = 2.2

/** How many dots a lit line carries in each direction it flows. */
export const DOTS_PER_LINE = 3

/** The share of a line's length over which a dot fades in at its start and out at its end. */
const DOT_FADE = 0.15

/**
 * How far along its line each dot is at `now` (0 to 1) and how visible it is (0 to 1, fading in and out at the
 * ends), evenly spread so the dots keep their spacing. Nothing at all when `animate` is false.
 */
export function dotsAt(now: number, animate: boolean): { t: number; alpha: number }[] {
  if (!animate) return []
  return Array.from({ length: DOTS_PER_LINE }, (_, i) => {
    const t = (now / DOT_PERIOD_MS + i / DOTS_PER_LINE) % 1
    return { t, alpha: Math.min(1, t / DOT_FADE, (1 - t) / DOT_FADE) }
  })
}
