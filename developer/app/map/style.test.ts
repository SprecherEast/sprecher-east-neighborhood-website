import { describe, expect, it } from 'vitest'

import { buildStyles, NODE_TOKENS, moduleTokens } from './style'

const types = [
  'site',
  'module',
  'platform-area',
  'feature',
  'page-cluster',
  'screen',
  'endpoint',
  'mcp-tool',
  'collection',
  'global',
  'block',
  'shared-component',
  'job',
  'note',
  'business-rule',
  'library',
  'scheduled-task',
  'decision',
  'guideline',
  'process-doc',
  'skill',
  'role',
  'subagent',
  'rule',
  'ci-workflow',
  'check',
  'group',
]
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
  const styles = buildStyles(types, layers)

  it('gives every node type a look no other type has (shape and colour together)', () => {
    const looks = types.map((t) => `${styles.nodes[t].shape}/${styles.nodes[t].token}`)
    expect(new Set(looks).size).toBe(types.length)
  })

  it('gives every relationship layer a colour and line style no other layer has', () => {
    const looks = layers.map((l) => `${styles.layers[l].token}/${styles.layers[l].dash}`)
    expect(new Set(looks).size).toBe(layers.length)
  })

  it('uses only theme tokens for colour', () => {
    for (const t of types) expect(NODE_TOKENS).toContain(styles.nodes[t].token)
    for (const l of layers) expect(NODE_TOKENS).toContain(styles.layers[l].token)
  })

  it('draws the roots and groups largest, and gives a data table its own square shape', () => {
    expect(styles.nodes.site.radius).toBeGreaterThan(styles.nodes.screen.radius)
    expect(styles.nodes.module.radius).toBeGreaterThan(styles.nodes.screen.radius)
    expect(styles.nodes.group.shape).toBe('ring')
    expect(styles.nodes.collection.shape).toBe('square')
    expect(styles.nodes.endpoint.shape).toBe('hexagon')
    expect(styles.nodes.library.shape).toBe('octagon')
    expect(styles.nodes.subagent.shape).toBe('diamond')
    expect(styles.nodes.check.shape).toBe('triangle')
  })

  it('is the same every time, whatever order the types arrive in', () => {
    expect(buildStyles([...types].reverse(), [...layers].reverse())).toEqual(styles)
  })

  it('still styles a type it has never heard of', () => {
    const more = buildStyles([...types, 'brand-new'], layers)
    expect(more.nodes['brand-new'].shape).toBeTruthy()
    const looks = Object.values(more.nodes).map((n) => `${n.shape}/${n.token}`)
    expect(new Set(looks).size).toBe(types.length + 1)
  })

  it('keeps the relationship colours apart from the amber that means a warning', () => {
    expect(NODE_TOKENS).not.toContain('warning')
  })
})

describe('moduleTokens', () => {
  it('gives each module its own colour, the same every time', () => {
    const keys = ['module:news', 'module:events', 'platform-area:ui']
    const tokens = moduleTokens(keys)
    expect(new Set(tokens.values()).size).toBe(3)
    expect([...moduleTokens([...keys].reverse())].sort()).toEqual([...tokens].sort())
  })
})

describe('primary node types', () => {
  it('marks the site and the modules as what the eye should find first, and nothing else', () => {
    const styles = buildStyles(['site', 'module', 'platform-area', 'group', 'note'], ['structure'])
    expect(styles.nodes.site.primary).toBe(true)
    expect(styles.nodes.module.primary).toBe(true)
    expect(styles.nodes['platform-area'].primary).toBe(false)
    expect(styles.nodes.note.primary).toBe(false)
  })
})
