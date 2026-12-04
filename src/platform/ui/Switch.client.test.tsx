// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Field } from './Field.client'
import { Switch } from './Switch.client'
import { expectAccessible } from './testing/expectAccessible'
import { TOUCH_TARGET } from './touchTarget'

// Radix Switch measures itself with ResizeObserver inside a form, which jsdom lacks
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

describe('Switch', () => {
  it('is a switch named by its label, off until turned on', () => {
    render(<Switch label="Dark mode" />)

    const control = screen.getByRole('switch', { name: 'Dark mode' })
    expect(control.getAttribute('aria-checked')).toBe('false')
    expect(control.getAttribute('data-state')).toBe('unchecked')
  })

  it('turns on and off by a click on the switch, announcing each state', async () => {
    const onCheckedChange = vi.fn()
    render(<Switch label="Dark mode" onCheckedChange={onCheckedChange} />)
    const control = screen.getByRole('switch', { name: 'Dark mode' })

    await userEvent.click(control)
    expect(control.getAttribute('aria-checked')).toBe('true')
    expect(onCheckedChange).toHaveBeenLastCalledWith(true)

    await userEvent.click(control)
    expect(control.getAttribute('aria-checked')).toBe('false')
    expect(onCheckedChange).toHaveBeenLastCalledWith(false)
  })

  it('turns on from a click on its visible label', async () => {
    render(<Switch label="Dark mode" />)

    await userEvent.click(screen.getByText('Dark mode'))

    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })

  it('turns on and off from the keyboard with Space and with Enter', async () => {
    render(<Switch label="Dark mode" />)
    const control = screen.getByRole('switch')

    await userEvent.tab()
    expect(document.activeElement).toBe(control)

    await userEvent.keyboard(' ')
    expect(control.getAttribute('aria-checked')).toBe('true')

    await userEvent.keyboard('{Enter}')
    expect(control.getAttribute('aria-checked')).toBe('false')
  })

  it('follows a value the caller holds', async () => {
    const onCheckedChange = vi.fn()
    const { rerender } = render(
      <Switch label="Dark mode" checked={false} onCheckedChange={onCheckedChange} />,
    )
    const control = screen.getByRole('switch')

    await userEvent.click(control)
    // The caller has not changed its value, so the switch has not moved
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(control.getAttribute('aria-checked')).toBe('false')

    rerender(<Switch label="Dark mode" checked onCheckedChange={onCheckedChange} />)
    expect(control.getAttribute('aria-checked')).toBe('true')
  })

  it('starts on with defaultChecked', () => {
    render(<Switch label="Dark mode" defaultChecked />)

    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })

  it('ignores a click and a key when disabled, and cannot be tabbed to', async () => {
    const onCheckedChange = vi.fn()
    render(<Switch label="Dark mode" disabled onCheckedChange={onCheckedChange} />)
    const control = screen.getByRole('switch')

    await userEvent.click(control)
    await userEvent.click(screen.getByText('Dark mode'))
    await userEvent.tab()
    await userEvent.keyboard(' ')

    expect(onCheckedChange).not.toHaveBeenCalled()
    expect(control.hasAttribute('disabled')).toBe(true)
    expect(document.activeElement).not.toBe(control)
  })

  it('keeps the label for screen readers only with hideLabel', () => {
    render(<Switch label="Dark mode" hideLabel />)

    expect(screen.getByRole('switch', { name: 'Dark mode' })).toBeTruthy()
    expect(screen.getByText('Dark mode').className).toContain('sr-only')
  })

  it('takes part in a form by its name and value', () => {
    const { container } = render(
      <form>
        <Switch label="Send me updates" name="updates" value="yes" defaultChecked />
      </form>,
    )

    const data = new FormData(container.querySelector('form') as HTMLFormElement)
    expect(data.get('updates')).toBe('yes')
  })

  it('uses the shared touch target, tokens only, a focus ring and calm motion', () => {
    render(<Switch label="Dark mode" />)
    const { className } = screen.getByRole('switch')

    // jsdom has no layout, so this pins the class only: the shared TOUCH_TARGET that makes a
    // 44 px tap area around the 44 x 24 px track (WCAG 2.5.8). The size itself is measured in a
    // browser, in e2e/touchTargets.spec.ts
    expect(className).toContain('h-6')
    expect(className).toContain('w-11')
    expect(className).toContain(TOUCH_TARGET)
    expect(className).toContain('focus-visible:outline-ring')
    expect(className).toContain('border-input')
    expect(className).toContain('data-[state=checked]:bg-primary-fill')
    expect(className).toContain('motion-reduce:transition-none')
    expect(className).not.toMatch(/#[0-9a-f]{3,6}|\b(?:bg|text|border)-(?:white|black|gray|slate)/)
  })

  it('slides its thumb the other way in a right-to-left page', () => {
    render(<Switch label="Dark mode" />)
    const thumb = screen.getByRole('switch').firstElementChild as HTMLElement

    expect(thumb.className).toContain('data-[state=checked]:translate-x-5')
    expect(thumb.className).toContain('rtl:data-[state=checked]:-translate-x-5')
    expect(thumb.className).toContain('motion-reduce:transition-none')
  })

  it('has no accessibility violations, on, off, disabled and with a hidden label', async () => {
    const { container } = render(
      <div>
        <Switch label="Off" />
        <Switch label="On" defaultChecked />
        <Switch label="Disabled" disabled />
        <Switch label="Hidden label" hideLabel />
      </div>,
    )

    await expectAccessible(container)
  })
})

describe('Switch, compact and in a colour', () => {
  it('keeps the default size and look when neither is given', () => {
    render(<Switch label="Dark mode" />)
    const control = screen.getByRole('switch')

    expect(control.className).toContain('h-6 w-11')
    expect(control.getAttribute('style')).toBeNull()
  })

  it('is a 28 x 16 px track with a 12 px thumb 2 px in, sliding 12 px, when compact', () => {
    render(<Switch label="Tables" size="compact" />)
    const control = screen.getByRole('switch')
    const thumb = control.firstElementChild as HTMLElement

    expect(control.className).toContain('h-4 w-7')
    expect(control.className).toContain('p-0.5')
    expect(control.className).toContain('duration-200')
    expect(thumb.className).toContain('size-3')
    expect(thumb.className).toContain('data-[state=checked]:translate-x-3')
  })

  it('shows a faint track and a pale thumb when off, and a dimmed switch when disabled, when compact', () => {
    render(<Switch label="Tables" size="compact" disabled />)
    const control = screen.getByRole('switch')

    expect(control.className).toContain('bg-foreground/12')
    expect((control.firstElementChild as HTMLElement).className).toContain('bg-muted-foreground')
    expect(control.className).toContain('disabled:opacity-[0.38]')
  })

  it('takes the colour it is given as its on track, with a white thumb', () => {
    render(<Switch label="Uses" size="compact" colour="#2b6cc4" />)
    const control = screen.getByRole('switch')

    expect(control.style.getPropertyValue('--switch-on')).toBe('#2b6cc4')
    expect(control.className).toContain('data-[state=checked]:bg-(--switch-on)')
    expect((control.firstElementChild as HTMLElement).className).toContain(
      'data-[state=checked]:bg-on-image',
    )
  })

  it('outlines its thumb on a coloured track, so the thumb shows against a light colour', () => {
    render(<Switch label="Uses" size="compact" colour="#ffb27a" defaultChecked />)
    const thumb = screen.getByRole('switch').firstElementChild as HTMLElement

    expect(thumb.className).toContain('data-[state=checked]:ring-1')
    expect(thumb.className).toContain('data-[state=checked]:ring-scrim/45')
    expect(thumb.className).toContain('size-3')
  })

  it('has no accessibility violations, compact and coloured, on and off', async () => {
    const { container } = render(
      <>
        <Switch label="Uses" size="compact" colour="#2b6cc4" defaultChecked />
        <Switch label="Data" size="compact" colour="#8f6a00" />
      </>,
    )

    await expectAccessible(container)
  })
})

describe('Field.Switch', () => {
  it('lays out inline and turns on from the field label', async () => {
    const onCheckedChange = vi.fn()
    const { container } = render(
      <Field label="Email me about events">
        <Field.Switch onCheckedChange={onCheckedChange} />
      </Field>,
    )

    await userEvent.click(screen.getByText('Email me about events'))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(
      screen.getByRole('switch', { name: 'Email me about events' }).getAttribute('aria-checked'),
    ).toBe('true')
    expect((container.firstElementChild as HTMLElement).className).toContain('flex-row')
  })

  it('is described by the hint and marked invalid with the error', () => {
    render(
      <Field label="Email me about events" hint="At most one a week." error="Choose one">
        <Field.Switch />
      </Field>,
    )
    const control = screen.getByRole('switch')

    expect(control.getAttribute('aria-invalid')).toBe('true')
    const described = (control.getAttribute('aria-describedby') ?? '').split(' ')
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'At most one a week.',
      'Choose one',
    ])
  })

  it('has no accessibility violations in a field with a hint and an error', async () => {
    const { container } = render(
      <form>
        <Field label="Email me about events" hint="At most one a week." error="Choose one">
          <Field.Switch name="events" />
        </Field>
      </form>,
    )

    await expectAccessible(container)
  })
})
