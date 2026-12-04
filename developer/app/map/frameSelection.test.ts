import { describe, expect, it } from 'vitest'

import { frameTarget, framedAlready } from './frameSelection'

const free = { x: 0, y: 0, w: 1000, h: 700 }

describe('frameTarget', () => {
  it('keeps the zoom between 0.9 and 1.4 for a part alone, centred on it', () => {
    expect(frameTarget({ x: 10, y: 20 }, [], free, 1000, 700, 0.3)).toEqual({
      k: 0.9,
      x: 10,
      y: 20,
    })
    expect(frameTarget({ x: 10, y: 20 }, [], free, 1000, 700, 5).k).toBe(1.4)
    expect(frameTarget({ x: 10, y: 20 }, [], free, 1000, 700, 1.1).k).toBe(1.1)
  })

  it('fits the farthest of the others with a radius and 60 by 30 more, in the room less 80 and 150', () => {
    const others = [
      { x: 100, y: 0, radius: 10 },
      { x: 0, y: -50, radius: 5 },
    ]
    // dx = 100 + 10 + 60 = 170, dy = 50 + 5 + 30 = 85 (and 0 + 10 + 30 from the first)
    const k = Math.min((1000 - 80) / (2 * 170), (700 - 150) / (2 * 85))
    expect(frameTarget({ x: 0, y: 0 }, others, free, 1000, 700, 1).k).toBeCloseTo(Math.min(1.4, k))
  })

  it('never zooms past 0.25 or 1.4, and lands the part in the middle of the free room', () => {
    const wide = [{ x: 90000, y: 0, radius: 1 }]
    expect(frameTarget({ x: 0, y: 0 }, wide, free, 1000, 700, 1).k).toBe(0.25)
    expect(frameTarget({ x: 0, y: 0 }, [{ x: 1, y: 1 }], free, 1000, 700, 1).k).toBe(1.4)
    const side = { x: 400, y: 0, w: 600, h: 700 }
    const t = frameTarget({ x: 0, y: 0 }, [], side, 1000, 700, 1)
    // the free room's middle is 200 px right of the drawing's: the centre is 200 / k to the left of the part
    expect(t.x).toBeCloseTo(-200 / t.k)
  })
})

describe('framedAlready', () => {
  const inFrame = [
    { x: 500, y: 350 },
    { x: 100, y: 100 },
    { x: 900, y: 600 },
  ]
  it('stays put when the part is near the middle, the frame set inside, and the zoom close to the target', () => {
    expect(framedAlready({ x: 560, y: 380 }, inFrame, free, 1, 1)).toBe(true)
  })
  it('flies when the part is more than 15% off the middle, a part is 40 px or 70 px too near an edge, or the zoom is off', () => {
    expect(framedAlready({ x: 700, y: 350 }, inFrame, free, 1, 1)).toBe(false)
    expect(framedAlready({ x: 500, y: 350 }, [...inFrame, { x: 30, y: 300 }], free, 1, 1)).toBe(
      false,
    )
    expect(framedAlready({ x: 500, y: 350 }, [...inFrame, { x: 300, y: 60 }], free, 1, 1)).toBe(
      false,
    )
    expect(framedAlready({ x: 500, y: 350 }, inFrame, free, 0.59, 1)).toBe(false)
    expect(framedAlready({ x: 500, y: 350 }, inFrame, free, 2.1, 1)).toBe(false)
    expect(framedAlready({ x: 500, y: 350 }, inFrame, free, 1.6, 0.5)).toBe(true)
  })
})
