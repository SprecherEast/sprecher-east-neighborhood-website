import { describe, expect, it } from 'vitest'

import { Fade, FADE_MS } from './fade'

const focus = (...ids: string[]) => ({ nodes: new Set(ids), links: new Set<string>() })

describe('Fade', () => {
  it('starts every node lit, and a node first seen takes its target at once', () => {
    const fade = new Fade()
    fade.step(0, ['a', 'b'], focus('a'), true)
    expect(fade.strength('a')).toBe(1)
    expect(fade.strength('b')).toBe(0)
  })

  it('eases toward a new focus over a few frames and never snaps', () => {
    const fade = new Fade()
    fade.step(0, ['a', 'b'], null, true)
    fade.step(16, ['a', 'b'], focus('a'), true)
    expect(fade.strength('b')).toBeLessThan(1)
    expect(fade.strength('b')).toBeGreaterThan(0.5)
    let now = 16
    let moving = true
    for (let i = 0; i < 40 && moving; i++)
      moving = fade.step((now += 16), ['a', 'b'], focus('a'), true)
    expect(moving).toBe(false)
    expect(fade.strength('b')).toBe(0)
    expect(now).toBeLessThan(16 + 40 * 16)
    expect(FADE_MS).toBeLessThan(300)
  })

  it('eases back to lit when the focus clears', () => {
    const fade = new Fade()
    fade.step(0, ['a', 'b'], focus('a'), true)
    fade.step(16, ['a', 'b'], null, true)
    expect(fade.strength('b')).toBeGreaterThan(0)
    expect(fade.strength('b')).toBeLessThan(1)
  })

  it('changes at once with reduced motion', () => {
    const fade = new Fade()
    fade.step(0, ['a', 'b'], null, false)
    fade.step(16, ['a', 'b'], focus('a'), false)
    expect(fade.strength('b')).toBe(0)
  })

  it('does not jump after a long pause', () => {
    const fade = new Fade()
    fade.step(0, ['a', 'b'], null, true)
    fade.step(60_000, ['a', 'b'], focus('a'), true)
    expect(fade.strength('b')).toBeGreaterThan(0)
  })

  it('forgets nodes that have gone', () => {
    const fade = new Fade()
    fade.step(0, ['a', 'b'], focus('a'), true)
    fade.step(16, ['a'], focus('a'), true)
    expect(fade.strength('b')).toBe(1)
  })
})
