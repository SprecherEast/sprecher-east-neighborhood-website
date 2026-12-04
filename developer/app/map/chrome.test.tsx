// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { HubList, ItemList, Section, StatTiles } from './DetailsBlocks'
import { GlowDot } from './Swatches'

afterEach(cleanup)

describe('the details panel, to the agreed spec', () => {
  it('heads a section in 10.5 px uppercase with a muted count', () => {
    render(
      <Section title="Uses" count={3}>
        <p>x</p>
      </Section>,
    )
    const heading = screen.getByRole('heading', { name: /Uses/ })
    expect(heading.className).toContain('text-[10.5px]')
    expect(heading.className).toContain('tracking-[1px]')
    expect(heading.className).toContain('uppercase')
    expect(screen.getByText('3').className).toContain('text-muted-foreground')
  })

  it('shows the counts as four tiles to a row, 8 px in, radius 10, a 17 px bold number and a 10.5 px label', () => {
    const { container } = render(
      <StatTiles
        stats={[
          { label: 'Uses', value: 4 },
          { label: 'Fields', value: 2 },
        ]}
      />,
    )
    expect(container.querySelector('ul')?.className).toContain('grid-cols-4')
    expect(container.querySelector('li > div')?.className).toContain('p-2')
    expect(container.querySelector('li > div')?.className).toContain('rounded-[10px]')
    expect(screen.getByText('4').className).toContain('text-[17px]')
    expect(screen.getByText('4').className).toContain('font-bold')
    expect(screen.getByText('Uses').className).toContain('text-[10.5px]')
  })

  it('lists rows 5 by 8 px in, radius 8, with an 8 px glowing dot, one line of name and a 11 px meta', () => {
    render(
      <ItemList
        items={[{ part: 1, name: 'Cache', kind: 'api', side: 'uses' }]}
        onSelect={() => undefined}
      />,
    )
    const row = screen.getByRole('button', { name: /Cache/ })
    expect(row.className).toContain('py-[5px]')
    expect(row.className).toContain('px-2')
    expect(row.className).toContain('rounded-lg')
    expect(row.className).toContain('hover:bg-primary/10')
    expect(screen.getByText('Cache').className).toContain('truncate')
    expect(screen.getByText('uses').className).toContain('text-[11px]')
    const dot = row.querySelector('span[data-glow-dot]') as HTMLElement
    expect(dot.className).toContain('size-2')
    expect(dot.style.boxShadow).toMatch(/^0px 0px 8px|0 0 8px/)
  })

  it('gives a hub list the same rows', () => {
    render(
      <HubList
        items={[{ id: 'm:site', name: 'Site', tone: 0, side: '3 areas' } as never]}
        colours={['#336699']}
        onOpen={() => undefined}
      />,
    )
    expect(screen.getByRole('button', { name: /Site/ }).className).toContain('py-[5px]')
  })
})

describe('GlowDot', () => {
  it('is a dot of the colour with a shadow of 0 0 8px in the same colour', () => {
    const { container } = render(<GlowDot colour="#336699" className="size-2" />)
    const dot = container.firstElementChild as HTMLElement
    expect(dot.style.boxShadow).toContain('8px')
    expect(dot.style.boxShadow).toContain('#336699')
    expect(dot.style.background).toContain('rgb(51, 102, 153)')
  })
})

describe('the segmented control and the group headings, in the map’s stylesheet', () => {
  const css = fs.readFileSync(path.resolve(__dirname, 'map.css'), 'utf8')
  const rule = css.slice(css.indexOf('.map-segmented'))

  it('has a darker track with a hairline, radius 10 and 3 px in, and buttons 6 by 8 px with radius 7', () => {
    expect(rule).toContain('border-radius: 10px')
    expect(rule).toContain('padding: 3px')
    expect(rule).toContain('padding: 6px 8px')
    expect(rule).toContain('border-radius: 7px')
  })

  it('fills the active button with the accent at 0.18 and an inset ring at 0.3', () => {
    expect(rule).toContain('18%')
    expect(rule).toContain('inset 0 0 0 1px')
    expect(rule).toContain('30%')
  })
})
