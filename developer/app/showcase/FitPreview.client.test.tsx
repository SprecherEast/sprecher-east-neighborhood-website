// @vitest-environment jsdom
// How a preview fits its box (#1533): centered and whole, whatever its size, and drawn as it is anywhere else.
import { cleanup, render } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FitPreview } from './FitPreview.client'
import { changeSize, holdPreviews } from './nearScreen.testkit'

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a preview in its box', () => {
  /**
   * jsdom has no layout, so the tests say it: the box is 300 x 164 with 16 px of padding, and an element stands where
   * its `data-at` (`left,top,width,height`) says. `scale` makes the preview's own wrapper and all in it smaller around
   * its middle, `translate` moves them, and `tall` is how tall the example is in the width it is given.
   */
  const place = (tall: (wide: number) => number = () => 80) => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const fitted = document.querySelector<HTMLElement>('[data-fitted]')
      if (!fitted || !fitted.contains(this)) return new DOMRect(0, 0, 300, 164)
      const wide = parseFloat(fitted.style.width) || 268
      const scale = Number(fitted.style.scale || 1)
      const moved = parseFloat(fitted.style.translate || '0')
      const at = this === fitted ? `0,0,${wide},${tall(wide)}` : this.getAttribute('data-at')
      const [x, y, width, height] = (at ?? '0,0,0,0').split(',').map(Number)
      const middle = 16 + wide / 2
      const left = middle + (16 + x - middle) * scale + moved
      return new DOMRect(left, y * scale, width * scale, height * scale)
    })
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(164)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
  }
  const box = (children: React.ReactNode) => {
    cleanup()
    const { container } = render(
      <div style={{ padding: 16 }}>
        <FitPreview>{children}</FitPreview>
      </div>,
    )
    changeSize()
    return container.querySelector<HTMLElement>('[data-fitted]') as HTMLElement
  }
  const PAINTED = { backgroundColor: 'rgb(1, 2, 3)' }

  it('leaves the example’s own elements as the example wrote them', () => {
    place()
    const fitted = box(<button className="mine">On</button>)
    expect(fitted.querySelector('button')?.outerHTML).toBe('<button class="mine">On</button>')
    // Nor from above: a class such as `*:justify-center` would style them without touching them
    for (let own = fitted.querySelector('button')?.parentElement; own; own = own.parentElement) {
      expect(own.className).not.toMatch(/(^|\s)(\*|\[&)/)
    }
  })

  it('puts what the example draws in the middle, not the empty box around it', () => {
    place()
    const fitted = box(
      <div>
        <span data-at="0,0,60,24" style={PAINTED} />
        <span data-at="70,30,30,24" style={PAINTED} />
      </div>,
    )
    // 100 px of 268 are drawn, from the left edge
    expect(fitted.style.translate).toBe('84px')
  })

  it('leaves one that fills the box, or centers itself, where it is', () => {
    place()
    expect(box(<div data-at="0,0,268,40" style={PAINTED} />).style.translate).toBe('')
    expect(box(<i data-at="104,0,60,24" style={PAINTED} />).style.translate).toBe('')
  })

  it('centers what replaces the waiting block, when it is just as tall', async () => {
    place()
    const preview = (drawn: React.ReactNode) => (
      <div style={{ padding: 16 }}>
        <FitPreview>{drawn}</FitPreview>
      </div>
    )
    const { container, rerender } = render(preview(<i data-at="104,0,60,36" style={PAINTED} />))
    changeSize()
    rerender(preview(<b data-at="0,0,100,36" style={PAINTED} />))
    // No size changed, so nothing says so but the new element itself
    const fitted = container.querySelector<HTMLElement>('[data-fitted]')
    await vi.waitFor(() => expect(fitted?.style.translate).toBe('84px'))
  })

  it('is fitted once more when a font arrives, which changes no size a box has', () => {
    place()
    const fonts = new EventTarget()
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })
    const fitted = box(<b data-at="0,0,100,36" style={PAINTED} />)
    fitted.querySelector('b')?.setAttribute('data-at', '0,0,60,36')
    fonts.dispatchEvent(new Event('loadingdone'))
    expect(fitted.style.translate).toBe('104px')
    cleanup()
    fitted.style.translate = '1px'
    fonts.dispatchEvent(new Event('loadingdone'))
    expect(fitted.style.translate).toBe('1px')
    Reflect.deleteProperty(document, 'fonts')
  })

  it('has no transition, which would make each size it reads the one before', () => {
    place()
    expect(box('Tall').className).toContain('transition-none')
  })

  it('shows one that is too wide whole, smaller and in the middle', () => {
    place()
    const fitted = box(<div data-at="0,0,536,100" style={PAINTED} />)
    expect(fitted.style.scale).toBe('0.5')
    const { left, right } = (fitted.firstElementChild as Element).getBoundingClientRect()
    expect([left, right]).toEqual([16, 284])
  })

  it('gives a wide table the width it needs, so the box it scrolls in does not cut it', () => {
    place()
    const fitted = box(
      <div data-at="0,0,268,60" style={{ overflowX: 'auto' }}>
        <b data-at="0,0,536,60" style={PAINTED} />
      </div>,
    )
    expect(fitted.style.width).toBe('536px')
    expect(fitted.style.scale).toBe('0.5')
  })

  it('leaves out what is not showing, such as the numbers in a closed row under a chart', () => {
    place()
    Object.defineProperty(Element.prototype, 'checkVisibility', {
      configurable: true,
      value(this: Element) {
        return !this.closest('[data-closed]')
      },
    })
    const fitted = box(
      <div>
        <i data-at="0,0,268,60" style={PAINTED} />
        <b data-closed data-at="0,0,900,60" style={PAINTED} />
      </div>,
    )
    expect(fitted.style.cssText).toBe('')
    Reflect.deleteProperty(Element.prototype, 'checkVisibility')
  })

  it('shows one that is too wide and too tall by the smaller of the two', () => {
    place(() => 528)
    const fitted = box(<div data-at="0,0,536,528" style={PAINTED} />)
    expect(fitted.style.scale).toBe('0.25')
    const { left, right } = (fitted.firstElementChild as Element).getBoundingClientRect()
    expect([left, right]).toEqual([83, 217])
  })

  it('leaves the layout of one that is too tall alone, so its height stays the one that was measured', () => {
    // Beside each other from 400 px, above each other before that
    place((wide) => (wide < 400 ? 528 : 100))
    const fitted = box('Tall')
    const drawn = fitted.style.cssText
    expect(fitted.style.width).toBe('')
    expect(fitted.style.getPropertyValue('zoom')).toBe('')
    expect(fitted.getBoundingClientRect().height).toBe(132)
    // Measured again and again, it stays as it is
    changeSize()
    changeSize()
    expect(fitted.style.cssText).toBe(drawn)
  })

  it('leaves out what the example itself cuts off, such as the end of a long name', () => {
    place()
    const fitted = box(
      <div data-at="0,0,100,24" style={{ overflowX: 'hidden' }}>
        <b data-at="0,0,900,24" style={PAINTED} />
      </div>,
    )
    expect(fitted.style.scale).toBe('')
    expect(fitted.style.translate).toBe('84px')
  })

  it.each([
    ['shows one that is too tall smaller, whole', 528, '0.25'],
    ['leaves one that fits as it is', 80, ''],
  ])('%s', (_what, height, scale) => {
    place(() => height)
    expect(box('Tall').style.scale).toBe(scale)
  })
})
