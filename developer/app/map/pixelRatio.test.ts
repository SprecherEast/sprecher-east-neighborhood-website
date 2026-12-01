import { describe, expect, it } from 'vitest'

import { capWindowPixelRatio, cappedRatio, MAX_PIXEL_RATIO } from './pixelRatio'

describe('cappedRatio', () => {
  it('draws at the screen’s ratio up to twice, and at one for a missing or odd value', () => {
    expect(cappedRatio(3)).toBe(MAX_PIXEL_RATIO)
    expect(cappedRatio(1.5)).toBe(1.5)
    expect(cappedRatio(undefined)).toBe(1)
    expect(cappedRatio(0.5)).toBe(1)
  })
})

describe('capWindowPixelRatio', () => {
  it('caps what the graph library reads while the map is shown, and gives the screen’s own back after', () => {
    const win = Object.create({ devicePixelRatio: 3 }) as Window
    const undo = capWindowPixelRatio(win)
    expect(win.devicePixelRatio).toBe(2)
    undo()
    expect(win.devicePixelRatio).toBe(3)
  })

  it('puts the browser’s own accessor back, so the window keeps its pixel ratio after the map', () => {
    // as in Chromium: an own, configurable accessor on the window, read live from the screen
    let screen = 3
    const get = () => screen
    const win = {} as Window
    Object.defineProperty(win, 'devicePixelRatio', { configurable: true, enumerable: true, get })
    const undo = capWindowPixelRatio(win)
    expect(win.devicePixelRatio).toBe(2)
    screen = 1.5
    expect(win.devicePixelRatio).toBe(1.5)
    undo()
    expect('devicePixelRatio' in win).toBe(true)
    expect(Object.getOwnPropertyDescriptor(win, 'devicePixelRatio')?.get).toBe(get)
    screen = 3
    expect(win.devicePixelRatio).toBe(3)
    // a second visit to the map caps it again
    capWindowPixelRatio(win)
    expect(win.devicePixelRatio).toBe(2)
  })

  it('changes nothing on a screen already within the cap', () => {
    const win = Object.create({ devicePixelRatio: 2 }) as Window
    capWindowPixelRatio(win)
    expect(Object.getOwnPropertyNames(win)).not.toContain('devicePixelRatio')
  })
})
