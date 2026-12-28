// @vitest-environment jsdom
// What a preview may do to the page around it (#1533): nothing.
import { act, cleanup, render, screen } from '@testing-library/react'
import { existsSync } from 'node:fs'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readShowcase } from '../shell/showcaseIndex'
import { exampleStem } from './exampleStem'
import { FitPreview } from './FitPreview.client'
import { changeSize, comeNear, holdPreviews } from './nearScreen.testkit'
import Page from './page'
import { previewOf } from './Preview'
import { EXAMPLES_LOADERS } from './showcaseRegistry'
import { WhenNear } from './WhenNear.client'

vi.mock(
  'next/link',
  async () => (await import('@/platform/ui/testing/nextLinkDouble')).nextLinkDouble,
)

beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const Throws = (): never => {
  throw new Error('boom')
}
const BADGES = 'src/platform/ui/Badge.examples'

describe('a preview', () => {
  it('is drawn only once it comes near the screen', async () => {
    const { container } = render(
      await previewOf({ file: `${BADGES}.tsx`, name: 'Default', kind: 'server' }),
    )
    expect(container.textContent).toBe('')
    await comeNear()
    expect(container.textContent).toBe('Parks')
  })

  it('draws a client example from the browser', async () => {
    render(await previewOf({ file: `${BADGES}.client.tsx`, name: 'Pressable', kind: 'client' }))
    await comeNear()
    expect(await screen.findByText(/What this means/)).toBeTruthy()
  })

  it('takes no focus, press or reading: it is inert', async () => {
    const { container } = render(
      await previewOf({ file: `${BADGES}.tsx`, name: 'Default', kind: 'server' }),
    )
    expect(container.firstElementChild?.hasAttribute('inert')).toBe(true)
  })

  it('that throws leaves a line in its place, and the rest of the page stays', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <>
        <p>The rest of the page</p>
        <WhenNear fallback="This preview did not load.">
          <Throws />
        </WhenNear>
      </>,
    )
    await comeNear()
    expect(screen.getByText('This preview did not load.')).toBeTruthy()
    expect(screen.getByText('The rest of the page')).toBeTruthy()
  })

  it('whose client file has no such example says so too', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(await previewOf({ file: `${BADGES}.client.tsx`, name: 'Missing', kind: 'client' }))
    await comeNear()
    expect(await screen.findByText('This preview did not load.')).toBeTruthy()
  })

  it.each(['server', 'client'] as const)(
    'whose %s example is not there says so instead of failing the page',
    async (kind) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const end = kind === 'client' ? '.client.tsx' : '.tsx'
      render(await previewOf({ file: `src/platform/ui/Nothing.examples${end}`, name: 'X', kind }))
      await comeNear()
      expect(await screen.findByText('This preview did not load.')).toBeTruthy()
    },
  )
})

describe('a preview in its box', () => {
  /**
   * jsdom has no layout, so the tests say it: the box is 300 x 164 with 16 px of padding, and an element stands where
   * its `data-at` (`left,top,width,height`) says. The zoom of the preview's own wrapper makes all of it smaller, and
   * `tall` is how tall what is drawn is, before the zoom and for the width it is given.
   */
  const place = (tall: (wide: number) => number = () => 80) => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const zoomed = document.querySelector<HTMLElement>('[data-zoomed]')
      const zoom = Number(zoomed?.style.zoom || 1)
      if (this === zoomed) {
        const wide = parseFloat(zoomed.style.width) || 268 / zoom
        return new DOMRect(16, 0, wide * zoom, tall(wide) * zoom)
      }
      const at = this.getAttribute('data-at')
      if (at === null) return new DOMRect(16, 0, 268, 164)
      const [x, y, width, height] = at.split(',').map(Number)
      return new DOMRect(16 + x * zoom, y * zoom, width * zoom, height * zoom)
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
    const moved = container.firstElementChild?.firstElementChild as HTMLElement
    return { moved, zoomed: moved.firstElementChild as HTMLElement }
  }
  const PAINTED = { backgroundColor: 'rgb(1, 2, 3)' }

  it('leaves the example’s own elements as the example wrote them', () => {
    place()
    const { moved } = box(<button className="mine">On</button>)
    expect(moved.querySelector('button')?.outerHTML).toBe('<button class="mine">On</button>')
    // Nor from above: a class such as `*:justify-center` would style them without touching them
    for (let own = moved.querySelector('button')?.parentElement; own; own = own.parentElement) {
      expect(own.className).not.toMatch(/(^|\s)(\*|\[&)/)
    }
  })

  it('puts what the example draws in the middle, not the empty box around it', () => {
    place()
    const { moved } = box(
      <div>
        <span data-at="0,0,60,24" style={PAINTED} />
        <span data-at="70,30,30,24" style={PAINTED} />
      </div>,
    )
    // 100 px of 268 are drawn, from the left edge
    expect(moved.style.translate).toBe('84px')
  })

  it('leaves one that fills the box, or centers itself, where it is', () => {
    place()
    expect(box(<div data-at="0,0,268,40" style={PAINTED} />).moved.style.translate).toBe('')
    expect(box(<i data-at="104,0,60,24" style={PAINTED} />).moved.style.translate).toBe('')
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
    const moved = container.firstElementChild?.firstElementChild as HTMLElement
    await vi.waitFor(() => expect(moved.style.translate).toBe('84px'))
  })

  it('is fitted once more when a font arrives, which changes no size a box has', () => {
    place()
    const fonts = new EventTarget()
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true })
    const { moved } = box(<b data-at="0,0,100,36" style={PAINTED} />)
    moved.querySelector('b')?.setAttribute('data-at', '0,0,60,36')
    fonts.dispatchEvent(new Event('loadingdone'))
    expect(moved.style.translate).toBe('104px')
    cleanup()
    moved.style.translate = '1px'
    fonts.dispatchEvent(new Event('loadingdone'))
    expect(moved.style.translate).toBe('1px')
    Reflect.deleteProperty(document, 'fonts')
  })

  it('shows one that is too wide whole, smaller and in the middle', () => {
    place()
    const { moved, zoomed } = box(<div data-at="0,0,536,100" style={PAINTED} />)
    expect(zoomed.style.zoom).toBe('0.5')
    expect(moved.style.translate).toBe('')
  })

  it('shows one that is too wide and too tall by the smaller of the two', () => {
    place(() => 528)
    const { moved, zoomed } = box(<div data-at="0,0,536,528" style={PAINTED} />)
    expect(zoomed.style.zoom).toBe('0.25')
    // 134 px of 268 are left to share
    expect(moved.style.translate).toBe('67px')
  })

  it('shows one that grows with its width, such as a picture, whole too', () => {
    place((wide) => wide)
    const { zoomed } = box(<div />)
    const { width, height } = zoomed.getBoundingClientRect()
    expect(height).toBeCloseTo(132)
    expect(width).toBeCloseTo(132)
  })

  it('leaves out what the example itself cuts off, such as the end of a long name', () => {
    place()
    const { moved, zoomed } = box(
      <div data-at="0,0,100,24" style={{ overflowX: 'hidden' }}>
        <b data-at="0,0,900,24" style={PAINTED} />
      </div>,
    )
    expect(zoomed.style.zoom).toBe('')
    expect(moved.style.translate).toBe('84px')
  })

  it.each([
    ['shows one that is too tall smaller, whole', 528, '0.25'],
    ['leaves one that fits as it is', 80, ''],
  ])('%s', (_what, height, zoom) => {
    place(() => height)
    expect(box('Tall').zoomed.style.zoom).toBe(zoom)
  })
})

describe('the examples files a preview loads', () => {
  it('are the ones the generated import map names', () => {
    for (const file of Object.keys(EXAMPLES_LOADERS)) {
      const end = file.endsWith('.client.tsx') ? '.examples.client.tsx' : '.examples.tsx'
      expect(`src/platform/${exampleStem(file)}${end}`).toBe(file)
      expect(existsSync(file), file).toBe(true)
    }
  })
})

describe('all the previews together', () => {
  it('open nothing over the page, move no focus, and give no id twice', async () => {
    const errors = vi.spyOn(console, 'error')
    const { container } = render(await Page())
    await comeNear()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    const drawn = container.querySelectorAll('[data-preview]')
    const expected = readShowcase(process.cwd()).flatMap((g) =>
      g.components.filter((c) => c.preview),
    )
    expect(drawn).toHaveLength(expected.length)
    expect(container.textContent).not.toContain('This preview did not load.')
    // An overlay that starts open is drawn at the end of the body and locks the page behind it
    expect([...document.body.children]).toEqual([container])
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(document.body)

    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id)
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
    expect(errors).not.toHaveBeenCalled()
  })
})
