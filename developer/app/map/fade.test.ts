import { describe, expect, it } from 'vitest'

import { DIM_EASE, Fade, FADED, FOCUS_FADED, fadedLevel } from './fade'

const focus = (traced = false, ...ids: string[]) => ({
  nodes: new Set(ids),
  links: new Set<string>(),
  traced,
})

describe('the agreed dim spec', () => {
  it('fades what is outside a focus to 0.14, and outside a traced path to 0.1', () => {
    expect(FOCUS_FADED).toBe(0.14)
    expect(FADED).toBe(0.1)
    expect(fadedLevel(focus())).toBe(0.14)
    expect(fadedLevel(focus(true))).toBe(0.1)
    expect(fadedLevel(null)).toBe(0.14)
  })

  it('moves 0.14 of the way to its target every frame', () => {
    expect(DIM_EASE).toBe(0.14)
    const fade = new Fade()
    fade.step(['a', 'b'], null, true)
    fade.step(['a', 'b'], focus(false, 'a'), true)
    expect(fade.strength('a')).toBe(1)
    expect(fade.strength('b')).toBeCloseTo(1 + (0.14 - 1) * 0.14)
    fade.step(['a', 'b'], focus(false, 'a'), true)
    expect(fade.strength('b')).toBeCloseTo(1 - 0.86 * (1 - 0.86 ** 2))
  })
})

describe('Fade', () => {
  it('lights every node, and a node first seen takes its target at once', () => {
    const fade = new Fade()
    fade.step(['a', 'b'], focus(false, 'a'), true)
    expect(fade.strength('a')).toBe(1)
    expect(fade.strength('b')).toBe(0.14)
  })

  it('settles on its target and then reports nothing moving', () => {
    const fade = new Fade()
    fade.step(['a', 'b'], null, true)
    let moving = true
    let frames = 0
    while (moving && frames < 200) {
      moving = fade.step(['a', 'b'], focus(false, 'a'), true)
      frames++
    }
    expect(moving).toBe(false)
    expect(fade.strength('b')).toBe(0.14)
  })

  it('eases back to lit when the focus clears', () => {
    const fade = new Fade()
    fade.step(['a', 'b'], focus(false, 'a'), true)
    fade.step(['a', 'b'], null, true)
    expect(fade.strength('b')).toBeGreaterThan(0.14)
    expect(fade.strength('b')).toBeLessThan(1)
  })

  it('changes at once with reduced motion', () => {
    const fade = new Fade()
    fade.step(['a', 'b'], null, false)
    fade.step(['a', 'b'], focus(false, 'a'), false)
    expect(fade.strength('b')).toBe(0.14)
  })

  it('forgets nodes that have gone', () => {
    const fade = new Fade()
    fade.step(['a', 'b'], focus(false, 'a'), true)
    fade.step(['a'], focus(false, 'a'), true)
    expect(fade.strength('b')).toBe(1)
  })
})
