import { describe, expect, it } from 'vitest'

import {
  type Point,
  fitBounds,
  fitBoundsInside,
  lerpCamera,
  MAX_ZOOM,
  MIN_ZOOM,
  pinchCamera,
  screenToWorld,
  worldToScreen,
  zoomAt,
  fitPadding,
  framingCamera,
} from './camera'

const cam = { tx: 100, ty: 50, k: 2 }

describe('camera', () => {
  it('converts between world and screen and back', () => {
    const s = worldToScreen(cam, 10, 20)
    expect(s).toEqual({ x: 120, y: 90 })
    const w = screenToWorld(cam, s.x, s.y)
    expect(w.x).toBeCloseTo(10)
    expect(w.y).toBeCloseTo(20)
  })

  it('zooms toward the pointer: the world point under it does not move', () => {
    const before = screenToWorld(cam, 300, 200)
    const next = zoomAt(cam, 300, 200, 1.5)
    const after = screenToWorld(next, 300, 200)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
    expect(next.k).toBeCloseTo(3)
  })

  it('keeps the zoom inside its limits', () => {
    expect(zoomAt(cam, 0, 0, 1000).k).toBe(MAX_ZOOM)
    expect(zoomAt(cam, 0, 0, 0.0001).k).toBe(MIN_ZOOM)
  })

  it('fits bounds in the view with a margin, centred', () => {
    const fit = fitBounds({ minX: -100, minY: -50, maxX: 100, maxY: 50 }, 800, 400, 40)
    const a = worldToScreen(fit, -100, -50)
    const b = worldToScreen(fit, 100, 50)
    expect(a.x).toBeGreaterThanOrEqual(40 - 0.001)
    expect(b.x).toBeLessThanOrEqual(760 + 0.001)
    expect((a.x + b.x) / 2).toBeCloseTo(400)
    expect((a.y + b.y) / 2).toBeCloseTo(200)
  })

  it('fits a single point without dividing by zero', () => {
    const fit = fitBounds({ minX: 5, minY: 5, maxX: 5, maxY: 5 }, 800, 400, 40)
    expect(Number.isFinite(fit.k)).toBe(true)
    expect(fit.k).toBeLessThanOrEqual(MAX_ZOOM)
  })

  it('pinches: two fingers moving apart zoom in around their middle, and a move pans', () => {
    const start: [Point, Point] = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ]
    const end: [Point, Point] = [
      { x: 50, y: 100 },
      { x: 250, y: 100 },
    ]
    const next = pinchCamera(cam, start, end)
    expect(next.k).toBeCloseTo(4)
    const mid = screenToWorld(cam, 150, 100)
    const now = worldToScreen(next, mid.x, mid.y)
    expect(now.x).toBeCloseTo(150)
    const panned = pinchCamera(cam, start, [
      { x: 130, y: 120 },
      { x: 230, y: 120 },
    ])
    expect(panned.k).toBeCloseTo(2)
    expect(panned.tx).toBeCloseTo(130)
    expect(panned.ty).toBeCloseTo(70)
  })

  it('moves part of the way toward a target', () => {
    const half = lerpCamera(cam, { tx: 200, ty: 150, k: 4 }, 0.5)
    expect(half.tx).toBeCloseTo(150)
    expect(half.k).toBeGreaterThan(2)
    expect(half.k).toBeLessThan(4)
    expect(lerpCamera(cam, { tx: 0, ty: 0, k: 1 }, 1)).toEqual({ tx: 0, ty: 0, k: 1 })
  })
})

describe('fitBoundsInside', () => {
  it('centres the bounds in the part of the view the panels leave free', () => {
    const insets = { left: 300, right: 100, top: 0, bottom: 50 }
    const fit = fitBoundsInside({ minX: -10, minY: -10, maxX: 10, maxY: 10 }, 1000, 650, insets, 20)
    const a = worldToScreen(fit, -10, -10)
    const b = worldToScreen(fit, 10, 10)
    expect((a.x + b.x) / 2).toBeCloseTo(300 + 300)
    expect((a.y + b.y) / 2).toBeCloseTo(300)
    expect(a.x).toBeGreaterThanOrEqual(300)
    expect(b.x).toBeLessThanOrEqual(900)
  })
})

describe('fitPadding', () => {
  const none = { left: 0, right: 0, top: 0, bottom: 0 }

  it('keeps a roomy margin on a big screen', () => {
    expect(fitPadding(1600, 1000, none)).toBe(70)
  })

  it('keeps the margin small on a phone, so the map fills the screen', () => {
    expect(fitPadding(320, 560, none)).toBeLessThanOrEqual(27)
    expect(fitPadding(320, 560, none)).toBeGreaterThanOrEqual(8)
  })

  it('counts only the free area when panels take some', () => {
    expect(fitPadding(1280, 800, { left: 368, right: 0, top: 0, bottom: 300 })).toBe(42)
  })
})

describe('framingCamera on a small free area', () => {
  it('keeps a margin in proportion to the space, so a phone above its details sheet still frames close up', () => {
    const bounds = { minX: 0, minY: 0, maxX: 400, maxY: 400 }
    const insets = { left: 0, right: 0, top: 72, bottom: 464 }
    const cam = framingCamera(bounds, 390, 844, insets, true)
    // the box fills at least half of the free height (844 - 72 - 464 = 308 px)
    expect(400 * cam.k).toBeGreaterThan(154)
  })
})
