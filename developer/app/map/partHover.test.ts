import type React from 'react'
import { describe, expect, it, vi } from 'vitest'

import { partHover } from './partHover'

const event = (pointerType: string) => ({ pointerType }) as React.PointerEvent

describe('partHover', () => {
  it('lights the part when a mouse enters and clears it when the mouse leaves', () => {
    const onHover = vi.fn()
    const handlers = partHover(onHover, 7)
    handlers.onPointerEnter?.(event('mouse'))
    expect(onHover).toHaveBeenLastCalledWith(7)
    handlers.onPointerLeave?.(event('mouse'))
    expect(onHover).toHaveBeenLastCalledWith(null)
  })

  it('ignores a touch or a pen, which only click', () => {
    const onHover = vi.fn()
    const handlers = partHover(onHover, 7)
    for (const kind of ['touch', 'pen']) {
      handlers.onPointerEnter?.(event(kind))
      handlers.onPointerLeave?.(event(kind))
    }
    expect(onHover).not.toHaveBeenCalled()
  })

  it('does nothing without a handler', () => {
    expect(partHover(undefined, 7)).toEqual({})
  })
})
