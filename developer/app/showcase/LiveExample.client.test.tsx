// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { DISMISSED_BANNERS_KEY } from '@/platform/lib/dismissedBanners'
import type { ExampleSettings } from '@/platform/ui/example'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { readShowcase } from '../shell/showcaseIndex'
import { PROBLEM } from './drawn'
import { LiveExample } from './LiveExample.client'
import { pageExample } from './pageExample'
import { found, holdPreviews } from './nearScreen.testkit'

// jsdom lacks the pointer capture and scrolling that a dropdown uses as it opens
beforeAll(() => {
  Object.assign(window.HTMLElement.prototype, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
    scrollIntoView: () => {},
  })
})
beforeEach(holdPreviews)
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const components = readShowcase(process.cwd()).flatMap((group) => group.components)
const exampleOf = (component: string, name: string) =>
  found(components.find((c) => c.name === component)?.examples.find((e) => e.name === name))

async function show(component: string, name: string) {
  const { file, kind, settings, source } = exampleOf(component, name)
  const view = render(
    <LiveExample {...{ file, name, kind, settings, source }} problem={PROBLEM}>
      {await pageExample({ file, name, kind })}
    </LiveExample>,
    { wrapper: ({ children }) => <article tabIndex={-1}>{children}</article> },
  )
  return { ...view, example: found(view.container.querySelector<HTMLElement>('[data-example]')) }
}

describe('an example to try', () => {
  it('changes with each of its settings, by the control of its kind, and starts over', async () => {
    const { example } = await show('Button', 'Default')
    const button = () => within(example).getByRole<HTMLButtonElement>('button')
    const [start, look] = [button().textContent, button().className]
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull()

    const label = screen.getByRole('textbox', { name: 'label' })
    await userEvent.clear(label)
    await userEvent.type(label, 'Hello')
    await waitFor(() => expect(button().textContent).toBe('Hello'))
    await userEvent.click(screen.getByRole('switch', { name: 'disabled' }))
    expect(button().disabled).toBe(true)
    await userEvent.click(screen.getByRole('combobox', { name: 'variant' }))
    await userEvent.click(screen.getByRole('option', { name: 'accent' }))
    expect(button().className).not.toBe(look)

    await userEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(button().textContent).toBe(start)
    expect(button().className).toBe(look)
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'label' }).value).toBe(start)
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull()
  }, 20_000)

  it('hands focus to its card when "Start over" goes away', async () => {
    const { container } = await show('Button', 'Default')
    await userEvent.click(screen.getByRole('switch', { name: 'disabled' }))
    screen.getByRole('button', { name: 'Start over' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(container.querySelector('article'))
  })

  it('does not count passing through with the Tab key as use', async () => {
    const { example } = await show('Button', 'Default')
    within(example).getByRole('button').focus()
    await userEvent.tab()
    await userEvent.tab({ shift: true })
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Start over' })).toBeTruthy()
  })

  it('shows the code it was drawn from', async () => {
    const { source } = exampleOf('Button', 'Sizes')
    const { container } = await show('Button', 'Sizes')
    const code = found(container.querySelector('details'))
    expect(code.open).toBe(false)
    await userEvent.click(within(code).getByText('Code'))
    expect(code.open).toBe(true)
    // The block numbers its lines, so each is looked for on its own
    const shown = code.querySelector('pre')?.textContent
    for (const line of source.split('\n')) expect(shown).toContain(line.trim())
  })

  it('forgets a banner it closed: when it starts over, and when the visitor leaves', async () => {
    const close = () => localStorage.setItem(DISMISSED_BANNERS_KEY, '["example"]')
    const { example, unmount } = await show('Button', 'Looks')
    await userEvent.click(within(example).getAllByRole('button')[0])
    close()
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(localStorage.getItem(DISMISSED_BANNERS_KEY)).toBeNull()
    close()
    window.dispatchEvent(new Event('pagehide'))
    expect(localStorage.getItem(DISMISSED_BANNERS_KEY)).toBeNull()
    close()
    unmount()
    expect(localStorage.getItem(DISMISSED_BANNERS_KEY)).toBeNull()
  })

  it('that throws leaves a line in its place, and starts over', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const settings: ExampleSettings = { label: { kind: 'text', default: 'a' } }
    const { kind } = exampleOf('Button', 'Default')
    const file = 'src/platform/ui/Nothing.examples.tsx'
    render(
      <LiveExample {...{ file, kind, settings }} name="X" source="" problem={PROBLEM}>
        As it starts
      </LiveExample>,
    )
    await userEvent.type(screen.getByRole('textbox', { name: 'label' }), 'b')
    expect(await screen.findByText('This example did not load.')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(screen.getByText('As it starts')).toBeTruthy()
  })

  it('asks again for code that did not load, once it starts over', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { example } = await show('Badge', 'Default')
    const label = () => screen.getByRole('textbox', { name: 'label' })
    vi.doMock('@/platform/ui/Badge.examples', () => {
      throw new Error('The network is gone')
    })
    vi.resetModules()
    await userEvent.type(label(), '!')
    expect(await within(example).findByText('This example did not load.')).toBeTruthy()

    vi.doUnmock('@/platform/ui/Badge.examples')
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }))
    await userEvent.type(label(), '?')
    expect(await within(example).findByText('Parks?')).toBeTruthy()
  })

  it('passes an axe check with its settings, after it was used', async () => {
    const { container } = await show('Badge', 'Default')
    await userEvent.type(screen.getByRole('textbox', { name: 'label' }), '!')
    await expectAccessible(container)
  })
})

describe('the settings of the examples', () => {
  it('named after a variant offer only options the component declares, and Default every one', () => {
    const wrong = components.flatMap(({ name, properties, examples }) =>
      examples.flatMap((example) =>
        Object.entries(example.settings).flatMap(([key, setting]) => {
          const declared = properties.find((p) => p.name === key && p.variant)?.options
          if (!declared || setting.kind !== 'choice') return []
          const offered = new Set<string>(setting.options)
          const fits =
            setting.options.every((option) => declared.includes(option)) &&
            (example.name !== 'Default' || declared.every((option) => offered.has(option)))
          return fits ? [] : [`${name} ${example.name}: ${key}`]
        }),
      ),
    )
    expect(wrong).toEqual([])
  })
})
