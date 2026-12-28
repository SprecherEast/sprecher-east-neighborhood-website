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
  /** Where each element stands: jsdom has no layout, so the tests say it (`left,top,width,height`). */
  const place = () => {
    const at = (element: Element) => {
      const [x, y, width, height] = (element.getAttribute('data-at') ?? '0,0,0,0')
        .split(',')
        .map(Number)
      return new DOMRect(x, y, width, height)
    }
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      // The box, 32 px of it padding, and the preview's own wrappers fill 300 x 164
      return this.hasAttribute('data-at') ? at(this) : new DOMRect(0, 0, 300, 164)
    })
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(164)
  }
  const box = (children: React.ReactNode) => {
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
    // 100 px of 300 are drawn, from the left edge
    expect(moved.style.translate).toBe('100px')
  })

  it('leaves one that fills the box, or centers itself, where it is', () => {
    place()
    expect(box(<div data-at="0,0,300,40" style={PAINTED} />).moved.style.translate).toBe('')
    expect(box(<i data-at="120,0,60,24" style={PAINTED} />).moved.style.translate).toBe('')
  })

  it('centers what replaces the waiting block, when it is just as tall', async () => {
    place()
    const preview = (drawn: React.ReactNode) => (
      <div style={{ padding: 16 }}>
        <FitPreview>{drawn}</FitPreview>
      </div>
    )
    const { container, rerender } = render(preview(<i data-at="120,0,60,36" style={PAINTED} />))
    changeSize()
    rerender(preview(<b data-at="0,0,100,36" style={PAINTED} />))
    // No size changed, so nothing says so but the new element itself
    const moved = container.firstElementChild?.firstElementChild as HTMLElement
    await vi.waitFor(() => expect(moved.style.translate).toBe('100px'))
  })

  it.each([
    ['shows one that is too tall smaller, whole', 528, '0.25'],
    ['leaves one that fits as it is', 80, ''],
  ])('%s', (_what, height, zoom) => {
    place()
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height)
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
