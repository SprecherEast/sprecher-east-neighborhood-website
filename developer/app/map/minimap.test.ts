import { describe, expect, it } from 'vitest'

import { insideCanvas } from './minimap'

describe('insideCanvas', () => {
  it('keeps a rectangle that fits as it is', () => {
    expect(insideCanvas({ x: 10, y: 10, w: 50, h: 30 }, 176, 112)).toEqual({
      x: 10,
      y: 10,
      w: 50,
      h: 30,
    })
  })

  it('pulls a rectangle that runs past an edge back inside, a pixel from it', () => {
    expect(insideCanvas({ x: -20, y: -5, w: 300, h: 200 }, 176, 112)).toEqual({
      x: 1,
      y: 1,
      w: 174,
      h: 110,
    })
  })

  it('draws nothing when the view lies outside, or is only a sliver inside', () => {
    expect(insideCanvas({ x: 200, y: 10, w: 40, h: 40 }, 176, 112)).toBeNull()
    expect(insideCanvas({ x: 174.5, y: 10, w: 40, h: 40 }, 176, 112)).toBeNull()
  })
})
