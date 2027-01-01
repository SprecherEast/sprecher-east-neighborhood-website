// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import * as Actions from './actions.client'
import * as Forms from './forms.client'
import * as Headers from './headers.client'
import * as Layout from './layout.client'
import * as Messages from './messages.client'
import * as Navigation from './navigation.client'
import * as Pictures from './pictures.client'

const { LiveField, LiveForm } = Forms
const { BandHeader, PhotoHeader } = Headers
const { LiveDialog, LiveToast } = Messages
const { LiveMenu, LiveTabs } = Navigation

// The test runner gives a picture's address; the build gives its size too
vi.mock('../pictures/sprecher-east-map.jpg', () => ({
  default: { src: '/map.jpg', width: 1200, height: 900 },
}))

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

const pick = (list: string, option: string) =>
  userEvent
    .click(screen.getByRole('combobox', { name: list }))
    .then(async () => userEvent.click(await screen.findByRole('option', { name: option })))
const nameOf = (control: HTMLElement) =>
  control.getAttribute('aria-label') ??
  (control as HTMLButtonElement).labels?.[0]?.textContent ??
  ''
const flip = (name: string) => userEvent.click(screen.getByRole('switch', { name }))

const lives = [Actions, Forms, Headers, Layout, Messages, Navigation, Pictures].flatMap((file) =>
  Object.entries(file).map(([name, Live]) => ({ name, Live })),
)

describe('every live sample', () => {
  it.each(lives)('$name takes every setting it offers', async ({ Live }) => {
    const { container } = render(<Live />)
    const controls = within(container.querySelector('[data-sample] + div') as HTMLElement)
    const sample = () => container.querySelector('[data-sample]')?.childElementCount
    for (const name of controls.queryAllByRole('combobox').map(nameOf)) {
      await userEvent.click(controls.getByRole('combobox', { name }))
      const options = (await screen.findAllByRole('option')).map(({ textContent }) => textContent)
      await userEvent.keyboard('{Escape}')
      for (const option of options) {
        await pick(name, option as string)
        expect(sample(), `${name}: ${option}`).toBeGreaterThan(0)
      }
    }
    for (const change of [
      ...controls.queryAllByRole('switch'),
      ...controls.queryAllByRole('button', { name: /^(Fewer|More)/ }),
    ]) {
      await userEvent.click(change)
      expect(sample()).toBeGreaterThan(0)
    }
  })
})

describe('the live samples', () => {
  it('checks the sample form as the real one does, then sends nothing', async () => {
    render(<LiveForm />)
    await userEvent.click(screen.getByRole('button', { name: 'Send Message' }))
    expect(await screen.findByText('Please enter your name')).toBeTruthy()

    await userEvent.type(screen.getByRole('textbox', { name: /Full Name/ }), 'Jordan')
    await userEvent.type(screen.getByRole('textbox', { name: /Email/ }), 'jordan@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send Message' }))
    expect(await screen.findByText(/nothing was sent/)).toBeTruthy()
  })

  it.each([
    ['Long text', 'textbox', 'Message'],
    ['List', 'combobox', 'Subject'],
    ['Money', 'textbox', 'Home value'],
    ['Checkbox', 'checkbox', 'Email me'],
    ['Switch', 'switch', 'Email me'],
  ])('turns the form field into: %s', async (kind, role, label) => {
    render(<LiveField />)
    await pick('Kind', kind)
    expect(screen.getByRole(role, { name: new RegExp(label) })).toBeTruthy()
  })

  it('brings a closed toast back', async () => {
    render(<LiveToast />)
    await pick('Goes away', 'Close')
    await userEvent.click(screen.getByRole('button', { name: /close|dismiss/i }))
    await userEvent.click(await screen.findByRole('button', { name: 'Show it again' }))
    expect(screen.getByText(/2027 rates/)).toBeTruthy()
  })

  it('opens the real dialog', async () => {
    render(<LiveDialog />)
    await userEvent.click(screen.getByRole('button', { name: 'Open the map' }))
    expect(await screen.findByRole('dialog', { name: 'Where we are' })).toBeTruthy()
  })

  it('draws as many links and tabs as the number says', async () => {
    render(<LiveMenu />)
    await userEvent.click(screen.getByRole('button', { name: 'More: Links' }))
    await userEvent.click(screen.getByText('Resources'))
    await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(4))
    cleanup()

    render(<LiveTabs />)
    await userEvent.click(screen.getByRole('button', { name: 'Fewer: Tabs' }))
    expect(screen.getAllByRole('tab')).toHaveLength(2)
  })

  it('changes the headers: the fade, the panel and the photo', async () => {
    const { container } = render(<PhotoHeader />)
    expect(container.querySelector('.hero-fade')).toBeTruthy()
    await flip('Photo fades')
    expect(container.querySelector('.hero-fade')).toBeNull()
    await flip('Glass panel')
    expect(screen.queryByText(/unofficial neighborhood guide/)).toBeNull()
    cleanup()

    const band = render(<BandHeader />)
    const pictures = () => band.container.querySelectorAll('img').length
    expect(pictures()).toBeGreaterThan(0)
    await pick('Photo', 'None')
    expect(pictures()).toBe(0)
  })
})
