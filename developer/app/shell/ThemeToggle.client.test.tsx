// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/platform/theme/ThemeProvider.client'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import { ThemeToggle } from './ThemeToggle.client'

const device = (dark: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: dark && query.includes('dark'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
const theme = () => document.documentElement.getAttribute('data-theme')
const toggle = () => screen.getByRole('switch', { name: 'Dark mode' })
const page = (
  <ThemeProvider>
    <ThemeToggle />
  </ThemeProvider>
)

beforeEach(() => {
  window.localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  device(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ThemeToggle', () => {
  it.each([
    [true, 'true', 'dark'],
    [false, 'false', 'light'],
  ])('starts from the device setting (dark: %s)', (dark, checked, expected) => {
    device(dark)
    render(page)
    expect(toggle().getAttribute('aria-checked')).toBe(checked)
    expect(theme()).toBe(expected)
  })

  it('switches the whole page, by press and by keyboard', async () => {
    render(page)
    await userEvent.click(toggle())
    expect(theme()).toBe('dark')

    toggle().focus()
    await userEvent.keyboard(' ')
    expect(theme()).toBe('light')
  })

  it('keeps the choice for the next page, over the device setting', async () => {
    render(page)
    await userEvent.click(toggle())
    cleanup()
    document.documentElement.removeAttribute('data-theme')

    render(page)
    expect(toggle().getAttribute('aria-checked')).toBe('true')
    expect(theme()).toBe('dark')
  })

  it('draws no switch until the theme is known, so it never shows the wrong side', () => {
    expect(renderToString(page)).not.toContain('role="switch"')
  })

  it('passes an axe check', async () => {
    const { container } = render(page)
    await expectAccessible(container)
  })
})
