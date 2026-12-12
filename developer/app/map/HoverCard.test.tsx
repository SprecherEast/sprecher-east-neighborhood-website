// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { buildClusters } from './clusters'
import { buildHierarchy } from './domains'
import { FIXTURE_GRAPH, indexIn } from './fixture'
import { HoverCard } from './HoverCard'
import { buildModel } from './model'
import { buildView, partId } from './view'

afterEach(cleanup)

const model = buildModel(FIXTURE_GRAPH)
const clusters = buildClusters(model)
const tree = buildHierarchy(model, clusters)
const view = buildView(model, clusters, tree, {
  rootOpen: true,
  modulesOpen: new Set(['business', 'shell']),
  open: new Set(['module:events']),
  hidden: new Set(),
  layersOn: new Set(['structure', 'data', 'code']),
  reveal: { endpoints: 'all', tables: 'all' },
})
const part = view.nodes.find((n) => n.id === partId(indexIn(model, 'collection:events')))

describe('the hover card', () => {
  it('shows the kind and domain, the name in bold, the summary and the hints joined by dots', () => {
    if (!part) throw new Error('the part is not drawn')
    const { container } = render(
      <HoverCard model={model} node={part} nodes={view.nodes} x={100} y={100} />,
    )
    expect(screen.getByText('table · Business areas')).toBeTruthy()
    expect(screen.getByText(part.label).className).toContain('font-bold')
    expect(container.textContent).toMatch(/\d+ links?/)
    const card = container.firstElementChild as HTMLElement
    expect(card.style.left).toBe('118px')
    expect(card.style.maxWidth).toBe('320px')
    expect(card.className).toContain('w-max')
    const kind = screen.getByText('table · Business areas')
    expect(kind.className).toContain('uppercase')
    expect(kind.className).toContain('tracking-[0.7px]')
    expect(kind.className).toContain('text-muted-foreground')
    expect(screen.getByText(part.label).className).toContain('text-[13px]')
    expect(container.querySelector('p.tabular-nums')?.className).toContain('text-[11px]')
    expect(card.className).toContain('map-tooltip-in_150ms')
  })

  it('flips to the pointer’s left near the right edge', () => {
    if (!part) throw new Error('the part is not drawn')
    const { container } = render(
      <HoverCard model={model} node={part} nodes={[]} x={window.innerWidth - 20} y={50} />,
    )
    const card = container.firstElementChild as HTMLElement
    expect(card.style.left).toBe('')
    expect(card.style.right).toBe('38px')
  })
})
