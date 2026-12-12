import { describe, expect, it } from 'vitest'

import { ClickTracker, DOUBLE_CLICK_MS } from './clickTracker'

describe('ClickTracker', () => {
  it('knows a second click on the same node soon after the first as a double-click', () => {
    const t = new ClickTracker()
    expect(t.click('a', 0)).toBe(false)
    expect(t.click('a', DOUBLE_CLICK_MS - 1)).toBe(true)
  })

  it('does not count a slow second click, or one on another node', () => {
    const t = new ClickTracker()
    t.click('a', 0)
    expect(t.click('a', DOUBLE_CLICK_MS + 1)).toBe(false)
    t.click('a', 1000)
    expect(t.click('b', 1100)).toBe(false)
  })

  it('counts two clicks on empty space (null) as a double-click on empty space', () => {
    const t = new ClickTracker()
    t.click(null, 0)
    expect(t.click(null, 100)).toBe(true)
    t.click('a', 150)
    expect(t.click(null, 200)).toBe(false)
  })

  it('takes a third click as the start of the next pair, not a second double-click', () => {
    const t = new ClickTracker()
    t.click('a', 0)
    expect(t.click('a', 100)).toBe(true)
    expect(t.click('a', 200)).toBe(false)
  })
})
