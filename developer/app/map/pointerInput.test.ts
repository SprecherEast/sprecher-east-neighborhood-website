// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { PointerInput } from './pointerInput'

const noop = () => undefined

describe('PointerInput', () => {
  it('cancels the click a tap on the map would send next, so it never lands on a sheet that opened under the finger', () => {
    const canvas = document.createElement('canvas')
    const input = new PointerInput({
      canvas,
      camera: () => ({ tx: 0, ty: 0, k: 1 }),
      setCamera: noop,
      userMoved: noop,
      nodeAt: () => -1,
      dragNode: noop,
      drop: noop,
      unpin: noop,
      zoomBy: noop,
      hover: noop,
      select: noop,
      toggleCollapse: noop,
    })
    const end = new Event('touchend', { cancelable: true })
    canvas.dispatchEvent(end)
    expect(end.defaultPrevented).toBe(true)
    input.destroy()
  })
})
