// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MAX_PIXEL_RATIO, QUIET_MS, cosmeticRunning, pixelRatio } from './quiet'

describe('cosmeticRunning', () => {
  afterEach(() => vi.restoreAllMocks())

  it('runs the breathing and travelling light only for a few seconds after the last interaction', () => {
    expect(cosmeticRunning(1000, 1000 + QUIET_MS, true)).toBe(true)
    expect(cosmeticRunning(1000 + QUIET_MS, 1000 + QUIET_MS, true)).toBe(false)
  })

  it('never runs with reduced motion', () => {
    expect(cosmeticRunning(0, 5000, false)).toBe(false)
  })

  it('never runs in a hidden tab', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    expect(cosmeticRunning(0, 5000, true)).toBe(false)
  })
})

describe('pixelRatio', () => {
  it('caps a dense screen, and treats a missing or odd value as 1', () => {
    expect(pixelRatio(3)).toBe(MAX_PIXEL_RATIO)
    expect(pixelRatio(1.5)).toBe(1.5)
    expect(pixelRatio(undefined)).toBe(1)
    expect(pixelRatio(0)).toBe(1)
  })
})
