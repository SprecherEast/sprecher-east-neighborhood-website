import { describe, expect, it } from 'vitest'

import { HOVER_SLOP, HoverGate } from './hoverGate'

describe('HoverGate', () => {
  it('lets a mouse hover, and never a touch or a pen', () => {
    const gate = new HoverGate()
    gate.pointer('mouse', 10, 10)
    expect(gate.allows()).toBe(true)
    gate.pointer('touch', 10, 10)
    expect(gate.allows()).toBe(false)
    gate.pointer('pen', 10, 10)
    expect(gate.allows()).toBe(false)
  })

  it('waits after a click until the pointer really moves', () => {
    const gate = new HoverGate()
    gate.pointer('mouse', 100, 100)
    gate.clicked()
    expect(gate.allows()).toBe(false)
    gate.pointer('mouse', 102, 101)
    expect(gate.allows()).toBe(false)
    gate.pointer('mouse', 100 + HOVER_SLOP + 1, 100)
    expect(gate.allows()).toBe(true)
  })

  it('says nothing can hover before any pointer is seen', () => {
    expect(new HoverGate().allows()).toBe(false)
  })
})
