// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import { buildModel } from './model'
import { buildStyles } from './style'
import { installMapEnvironment, show } from './systemMap.testkit'

installMapEnvironment()

const model = buildModel(FIXTURE_GRAPH)
const styles = buildStyles(model.graph.layers.map((l) => l.key))
const switchOf = (name: RegExp) => screen.getByRole('switch', { name }) as HTMLElement

describe('the map’s toggles', () => {
  it('turn on in the exact colour of the line each one stands for', () => {
    show()
    for (const layer of model.graph.layers.filter((l) => styles.layers[l.key])) {
      const control = switchOf(new RegExp(layer.label))
      expect(control.style.getPropertyValue('--switch-on')).toBe(
        `var(--${styles.layers[layer.key].token})`,
      )
    }
  })

  it('are the site’s normal 44 x 24 switch, as on every other screen', () => {
    show()
    for (const name of [/Data model/, /Database tables/, /Single-key shortcuts/]) {
      expect(switchOf(name).className).toContain('h-6 w-11')
      expect(switchOf(name).className).not.toContain('h-4 w-7')
    }
  })

  it('leave a setting that draws nothing in the default accent', () => {
    show()
    expect(switchOf(/Single-key shortcuts/).style.getPropertyValue('--switch-on')).toBe('')
  })

  it('turn on in the colour of the kind of part they show (tables, endpoints)', () => {
    show()
    expect(switchOf(/Database tables/).style.getPropertyValue('--switch-on')).toBe('var(--chart-5)')
    expect(switchOf(/API endpoints/).style.getPropertyValue('--switch-on')).toBe('var(--chart-6)')
  })
})

describe('the domain chips', () => {
  it('are pills with an 8 px dot, and a hidden domain has a line through its name and a dimmed dot', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    show()
    const chips = screen.getAllByRole('button', { pressed: true })
    const chip = chips.find((c) => c.querySelector('span.size-2'))
    if (!chip) throw new Error('no domain chip')
    expect(chip.className).toContain('rounded-full')
    expect(chip.className).not.toContain('line-through')
    await userEvent.click(chip)
    const hidden = screen.getByRole('button', { name: chip.textContent ?? '', pressed: false })
    expect(hidden.className).toContain('line-through')
    expect(hidden.className).toContain('text-muted-foreground')
    // the name stays at full strength (4.5:1 text); only the decorative dot fades
    expect(hidden.className).not.toMatch(/(^| )opacity-/)
    expect(hidden.querySelector('span.size-2')?.className).toContain('opacity-[0.38]')
  })
})
