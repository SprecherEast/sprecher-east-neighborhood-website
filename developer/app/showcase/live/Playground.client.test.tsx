// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { Playground } from './Playground.client'

// jsdom lacks the pointer, scrolling and size APIs the kit's Select, Tabs and Checkbox call
beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  })
})
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(cleanup)

const sample = (
  <Playground
    name="Sample"
    settings={{
      look: {
        kind: 'choice',
        label: 'Look',
        start: 'a',
        options: { a: 'First', b: 'Second' },
      },
      count: { kind: 'number', label: 'Links', min: 1, max: 3, start: 2 },
      on: { kind: 'switch', label: 'Icon', start: false },
      size: { kind: 'switch', label: 'Big icon', start: false, when: { on: [true] } },
    }}
  >
    {(values) => <output>{JSON.stringify(values)}</output>}
  </Playground>
)
const values = () => JSON.parse(document.querySelector('output')?.textContent ?? '')
const box = () => screen.getByRole('spinbutton', { name: 'Links' }) as HTMLInputElement
const more = () => screen.getByRole('button', { name: 'More: Links' }) as HTMLButtonElement
const fewer = () => screen.getByRole('button', { name: 'Fewer: Links' }) as HTMLButtonElement

describe('Playground', () => {
  it('starts from each start value', () => {
    render(sample)
    expect(values()).toEqual({ look: 'a', count: 2, on: false, size: false })
  })

  it('changes the component with the list and the switch', async () => {
    render(sample)
    await userEvent.click(screen.getByRole('combobox', { name: 'Look' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Second' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Icon' }))
    expect(values()).toEqual({ look: 'b', count: 2, on: true, size: false })
  })

  it('counts up and down, and stops at each end', async () => {
    render(sample)
    await userEvent.click(more())
    expect(values().count).toBe(3)
    expect(more().getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(fewer())
    await userEvent.click(fewer())
    expect(values().count).toBe(1)
    expect(fewer().getAttribute('aria-disabled')).toBe('true')
  })

  it.each([
    ['3', 3],
    ['99', 3],
    ['-4', 1],
    ['', 2],
    ['2.4', 2],
    ['2.6', 3],
  ])('keeps a typed "%s" inside the limits', (typed, kept) => {
    render(sample)
    fireEvent.change(box(), { target: { value: typed } })
    fireEvent.blur(box())
    expect(values().count).toBe(kept)
  })

  it('lets a number be cleared and typed again', async () => {
    render(sample)
    await userEvent.clear(box())
    await userEvent.type(box(), '3')
    expect(values().count).toBe(3)
  })

  it('keeps the keyboard where it is when a press reaches a limit', async () => {
    render(sample)
    more().focus()
    await userEvent.keyboard('{Enter}{Enter}')
    expect(values().count).toBe(3)
    expect(document.activeElement).toBe(more())
  })

  it('says whose settings they are, and hides one that would change nothing', async () => {
    render(sample)
    expect(screen.getByRole('group', { name: 'Sample settings' })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: 'Big icon' })).toBeNull()
    await userEvent.click(screen.getByRole('switch', { name: 'Icon' }))
    expect(screen.getByRole('switch', { name: 'Big icon' })).toBeTruthy()
  })

  it('takes a still sample out of the tab order, and leaves its controls in it', () => {
    render(
      <Playground
        name="Sample"
        still
        settings={{ on: { kind: 'switch', label: 'Icon', start: true } }}
      >
        {() => <button type="button">Sample</button>}
      </Playground>,
    )
    expect(screen.getByText('Sample').closest('[inert]')).toBeTruthy()
    expect(screen.getByRole('switch').closest('[inert]')).toBeNull()
  })

  it('passes an axe check', async () => {
    const { container } = render(sample)
    await expectAccessible(container)
  })
})
