// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { recorder } from './canvasRecorder.testkit'
import { drawLine } from './flow2d'
import { LAYER_TYPES } from './layerTypes'
import {
  DASHES,
  layerBaseWidth,
  swatchLine,
  SWATCH_EMPHASIS,
  SWATCH_SCALE,
  THICKNESS_SAMPLES,
} from './lineSpec'
import { palette } from './paint2d.testkit'
import { StripeSwatch } from './Swatches'
import { buildStyles, NODE_TOKENS } from './style'
import type { ViewLink, ViewNode } from './view'

afterEach(cleanup)

const layers = Object.keys(LAYER_TYPES)
const styles = buildStyles(layers)

const node = (id: string, x: number, level: ViewNode['level'] = 'part'): ViewNode =>
  ({ id, x, y: 0, level, radius: 8, tone: 0, kind: 'ui', part: 1, collapsed: false }) as ViewNode

/** The width the map strokes a layer's line at when it stands for no more than the base: count 0, zoom 1. */
function mapWidth(layer: string, tree = layer === 'structure') {
  const link: ViewLink = {
    key: `a|b|${layer}`,
    source: node('a', 0, tree ? 'module' : 'part'),
    target: node('b', 100),
    layer,
    count: 0,
    tree,
  }
  const ctx = recorder()
  const tokens = Object.fromEntries(NODE_TOKENS.map((t) => [t, '#336699']))
  drawLine(
    ctx,
    link,
    1,
    {
      look: {
        palette: { ...palette, tokens } as unknown as typeof palette,
        areas: ['#112233'],
        focus: null,
        selected: null,
      },
      styles,
      animate: false,
      dim: () => 1,
      ap: () => 1,
      nodeCount: 10,
    },
    0,
  )
  return ctx.ops.filter((o) => o.name === 'stroke').at(-1)?.lineWidth
}

describe('the swatch line, the one definition the map and every swatch read', () => {
  it('takes its width from the shared base widths by one emphasis, the same for every layer', () => {
    for (const layer of layers) {
      const { type } = styles.layers[layer]
      expect(swatchLine(layer, type).width, layer).toBeCloseTo(
        SWATCH_SCALE * layerBaseWidth(layer, type) ** SWATCH_EMPHASIS,
      )
    }
  })

  it('keeps the map’s order: a layer the map draws thicker is never drawn thinner in its swatch', () => {
    for (const a of layers)
      for (const b of layers) {
        const [wa, wb] = [mapWidth(a) ?? 0, mapWidth(b) ?? 0]
        const [sa, sb] = [
          swatchLine(a, styles.layers[a].type).width,
          swatchLine(b, styles.layers[b].type).width,
        ]
        if (wa > wb + 1e-9) expect(sa, `${a} over ${b}`).toBeGreaterThan(sb)
      }
  })

  it('is also the width of a structure line between parts, which the map draws without the drill-down flag', () => {
    const { type } = styles.layers.structure
    expect(mapWidth('structure', false)).toBeCloseTo(layerBaseWidth('structure', type))
  })

  it('is emphasised a little over the map: structure at least twice a plain line, plain clearly over data, data over 1 px', () => {
    const width = (layer: string) => swatchLine(layer, styles.layers[layer].type).width
    expect(width('structure')).toBeGreaterThanOrEqual(2 * width('code'))
    expect(width('code')).toBeGreaterThanOrEqual(1.25 * width('data'))
    expect(width('data')).toBeGreaterThanOrEqual(1)
    expect(width('structure')).toBeGreaterThan(4)
    expect(width('structure')).toBeLessThan(5.5)
  })

  it('draws structure thicker than the other kinds and data thinner', () => {
    const width = (layer: string) => swatchLine(layer, styles.layers[layer].type).width
    for (const layer of layers.filter((l) => l !== 'structure'))
      expect(width('structure'), layer).toBeGreaterThan(width(layer))
    for (const layer of layers.filter((l) => l !== 'data'))
      expect(width('data'), layer).toBeLessThanOrEqual(width(layer))
    expect(width('data')).toBeLessThan(width('code'))
  })

  it('carries the line type’s own dashes', () => {
    for (const layer of layers) {
      const { type } = styles.layers[layer]
      expect(swatchLine(layer, type).dash, layer).toEqual(DASHES[type])
    }
  })

  it('has a thin and a thick sample for the legend, the thick one wider, both from the same widths', () => {
    expect(THICKNESS_SAMPLES.thick).toBeGreaterThan(THICKNESS_SAMPLES.thin * 2.5)
    expect(THICKNESS_SAMPLES.thin).toBeGreaterThanOrEqual(1)
  })
})

describe('StripeSwatch', () => {
  it('draws exactly the layer’s width, dash and colour from the line spec, whatever its layer', () => {
    for (const layer of layers) {
      const { type, token } = styles.layers[layer]
      const { container } = render(<StripeSwatch layer={layer} type={type} token={token} />)
      const bar = container.querySelector('span > span') as HTMLElement
      const line = swatchLine(layer, type)
      expect(bar.style.height, layer).toBe(`${line.width}px`)
      expect(bar.style.background, layer).toContain(`var(--${token})`)
      if (line.dash) expect(bar.style.background, layer).toContain(`${line.dash[0]}px`)
      else expect(bar.style.background, layer).not.toContain('repeating')
      cleanup()
    }
  })
})
