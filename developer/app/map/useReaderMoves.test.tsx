// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import React, { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useReaderMoves } from './useReaderMoves'

function Surface({ onMove }: { onMove: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useReaderMoves(box, onMove)
  return (
    <div ref={box}>
      <canvas data-testid="canvas" />
    </div>
  )
}

describe('useReaderMoves', () => {
  afterEach(cleanup)

  it.each(['wheel', 'touchmove'])(
    'hears a %s even when the graph library stops it from bubbling',
    (type) => {
      const onMove = vi.fn()
      const { getByTestId } = render(<Surface onMove={onMove} />)
      const canvas = getByTestId('canvas')
      // the zoom library on the canvas stops every wheel and touch it handles
      canvas.addEventListener(type, (e) => e.stopImmediatePropagation())
      canvas.dispatchEvent(new Event(type, { bubbles: true }))
      expect(onMove).toHaveBeenCalledTimes(1)
    },
  )

  it('counts a pressed mouse moving as a pan, and neither a passing mouse nor a tap', () => {
    const onMove = vi.fn()
    const { getByTestId } = render(<Surface onMove={onMove} />)
    const canvas = getByTestId('canvas')
    const move = (buttons: number) => {
      const e = new Event('pointermove', { bubbles: true })
      Object.defineProperty(e, 'buttons', { value: buttons })
      canvas.dispatchEvent(e)
    }
    move(0)
    canvas.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(onMove).not.toHaveBeenCalled()
    move(1)
    expect(onMove).toHaveBeenCalledTimes(1)
  })
})
