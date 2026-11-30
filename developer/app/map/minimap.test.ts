import { describe, expect, it } from 'vitest'

import { miniFrame, miniToGraph } from './minimap'

describe('miniFrame', () => {
  it('fits every node and the part on screen inside the minimap, centred', () => {
    const frame = miniFrame(
      [
        { x: -100, y: 0 },
        { x: 100, y: 50 },
      ],
      { x: -50, y: -50, w: 100, h: 100 },
      220,
      120,
      10,
    )
    expect(frame).not.toBeNull()
    const f = frame as NonNullable<typeof frame>
    // 200 across and 100 up (the viewport reaches -50 to 50): 200 wide fits 200, 100 high fits 100
    expect(f.scale).toBeCloseTo(1)
    const left = -100 * f.scale + f.ox
    const right = 100 * f.scale + f.ox
    expect(left + right).toBeCloseTo(220)
  })

  it('turns a click on the minimap back into a point of the graph', () => {
    const f = miniFrame(
      [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      null,
      120,
      120,
      10,
    )
    expect(f && miniToGraph(f, 60, 60)).toEqual({ x: 50, y: 50 })
  })

  it('draws nothing before the nodes have places', () => {
    expect(miniFrame([{}], null, 100, 100)).toBeNull()
  })
})
