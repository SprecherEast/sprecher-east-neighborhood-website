import { describe, expect, it } from 'vitest'

import { layerType, LAYER_TYPES } from './layerTypes'
import { linkType } from './spec'
import { buildStyles } from './style'

describe('the one mapping of our layers to the agreed line types', () => {
  it('reads components as a way to follow and code as a use', () => {
    expect(layerType('ui')).toBe('flow')
    expect(layerType('api')).toBe('flow')
    expect(layerType('mcp')).toBe('flow')
    expect(layerType('jobs')).toBe('flow')
    expect(layerType('code')).toBe('uses')
    expect(layerType('libraries')).toBe('uses')
    expect(layerType('ci')).toBe('uses')
    expect(layerType('data')).toBe('data')
    expect(layerType('rules')).toBe('applies')
    expect(layerType('skills')).toBe('applies')
    expect(layerType('agents')).toBe('applies')
    expect(layerType('docs')).toBe('mention')
    expect(layerType('structure')).toBe('other')
    expect(layerType('nothing-known')).toBe('other')
  })

  it('is what the drawing and the legend swatches read: each layer’s style carries its type', () => {
    const layers = Object.keys(LAYER_TYPES)
    const styles = buildStyles(layers)
    for (const layer of layers) expect(styles.layers[layer].type, layer).toBe(layerType(layer))
  })

  it('is what the layout reads for a line’s length and strength, the types it has no number for being "other"', () => {
    for (const layer of Object.keys(LAYER_TYPES)) {
      const type = layerType(layer)
      const known = ['data', 'flow', 'uses', 'applies'].includes(type)
      expect(linkType(layer), layer).toBe(known ? type : 'other')
    }
  })
})
