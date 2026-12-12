import { afterEach, describe, expect, it, vi } from 'vitest'

import { settledOpening } from './openingSettled.testkit'

const places = (seed: number) => settledOpening(seed).nodes.map((n) => [n.id, n.x, n.y] as const)

describe('a seeded opening layout', () => {
  afterEach(() => vi.restoreAllMocks())

  it('settles the same places every run, whatever the page’s own dice roll', () => {
    // 95028 is a layout where two parts come within a pixel of each other and are nudged apart
    const first = (vi.spyOn(Math, 'random').mockReturnValue(0.1), places(95028))
    const second = (vi.spyOn(Math, 'random').mockReturnValue(0.9), places(95028))
    expect(second).toEqual(first)
  })
})
