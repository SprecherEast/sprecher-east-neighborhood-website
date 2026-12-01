import { describe, expect, it } from 'vitest'

import { buildStyles, dashPattern, NODE_TOKENS } from './style'

const layers = [
  'structure',
  'docs',
  'code',
  'ui',
  'data',
  'api',
  'mcp',
  'jobs',
  'libraries',
  'skills',
  'agents',
  'rules',
  'ci',
]

describe('buildStyles', () => {
  const styles = buildStyles(layers)

  it('gives every relationship layer a colour and line style no other layer has', () => {
    const looks = layers.map((l) => `${styles.layers[l].token}/${styles.layers[l].dash}`)
    expect(new Set(looks).size).toBe(layers.length)
  })

  it('uses only theme tokens for colour, and never the amber that means a warning', () => {
    for (const l of layers) expect(NODE_TOKENS).toContain(styles.layers[l].token)
    expect(NODE_TOKENS).not.toContain('warning')
  })

  it('draws structure as the plain line', () => {
    expect(styles.layers.structure.dash).toBe('solid')
  })

  it('gives the layers switched on as the map opens hues of their own', () => {
    const opening = [
      'structure',
      'docs',
      'code',
      'ui',
      'data',
      'api',
      'mcp',
      'jobs',
      'libraries',
      'ci',
    ]
    const tokens = opening.map((l) => styles.layers[l].token)
    expect(new Set(tokens).size).toBe(opening.length)
  })

  it('still styles a layer it has never heard of, with a look no other layer has', () => {
    const more = buildStyles([...layers, 'brand-new'])
    const looks = Object.values(more.layers).map((l) => `${l.token}/${l.dash}`)
    expect(new Set(looks).size).toBe(layers.length + 1)
  })

  it('is the same every time, whatever order the layers arrive in', () => {
    expect(buildStyles([...layers].reverse())).toEqual(styles)
  })
})

describe('dashPattern', () => {
  it('turns a stripe into a canvas dash, and a solid line into none', () => {
    expect(dashPattern('solid')).toBeNull()
    expect(dashPattern('long')).toEqual([6, 4])
    expect(dashPattern('dots')?.length).toBe(2)
  })
})
