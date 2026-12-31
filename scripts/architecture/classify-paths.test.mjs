import { execFileSync } from 'node:child_process'

import { describe, expect, it } from 'vitest'

import { classify, GROUPS, matchingRows, UNGROUPED_PATHS } from './model.mjs'

describe('classify: area and layer', () => {
  it('reads the area and the layer of a business area file', () => {
    expect(classify('src/modules/events/domain/upcoming.ts')).toEqual({
      group: 'business',
      area: 'events',
      layer: 'domain/',
    })
    expect(classify('src/modules/agents/cms/tools/x.ts')).toEqual({
      group: 'business',
      area: 'agents',
      layer: 'cms/',
    })
    expect(classify('src/modules/news/server.ts')).toEqual({
      group: 'business',
      area: 'news',
      layer: 'server.ts',
    })
    expect(classify('src/modules/news/index.ts').layer).toBe('index.ts')
    expect(classify('src/modules/news/index.test.ts').layer).toBeNull()
    // the area's address file sits beside the entry files (L11, #1981)
    expect(classify('src/modules/accounts/paths.ts').layer).toBe('paths.ts')
    expect(classify('src/modules/verification/domain/paths.ts').layer).toBe('domain/')
  })

  it('names the platform folder as the area', () => {
    expect(classify('src/platform/payload/roles.ts')).toEqual({
      group: 'services',
      area: 'payload',
      layer: null,
    })
    expect(classify('src/platform/lib/paging.ts').area).toBe('lib')
  })

  it('makes each document folder its own area', () => {
    expect(classify('docs/guidelines/security.md').area).toBe('docs/guidelines')
    expect(classify('docs/ui/a/b.md').area).toBe('docs/ui')
    expect(classify('.agents/skills/x/SKILL.md').area).toBe('.agents/skills')
  })

  it('makes .claude/rules its own area and leaves standalone root documents without one', () => {
    expect(classify('.claude/rules/claude-code-setup.md')).toEqual({
      group: 'governance',
      area: '.claude/rules',
      layer: null,
    })
    expect(classify('AGENTS.md')).toEqual({ group: 'governance', area: null, layer: null })
  })

  it('classifies nested paths under src/modules only for a listed area', () => {
    expect(classify('src/modules/eventz/domain/upcoming.ts')).toEqual({
      group: null,
      area: null,
      layer: null,
    })
    expect(matchingRows('src/modules/eventz/index.ts')).toEqual([])
    expect(classify('src/modules/README.md')).toEqual({
      group: 'business',
      area: null,
      layer: null,
    })
  })

  it('gives a path no row matches no group', () => {
    expect(classify('somewhere/new.txt')).toEqual({ group: null, area: null, layer: null })
  })
})

describe('the narrowed src/app row (issue 1699)', () => {
  it('puts only files directly in src/app in the app shell; src/app/(payload)/ is a platform service', () => {
    expect(classify('src/app/custom.scss').group).toBe('shell')
    expect(classify('src/app/(payload)/custom.scss').group).toBe('services')
    expect(classify('src/app/(payload)/admin/importMap.js').group).toBe('services')
  })

  it('leaves a new folder directly under src/app without a group, so it must be listed', () => {
    expect(classify('src/app/newfolder/page.tsx').group).toBeNull()
  })
})

describe('the repository walk', () => {
  const tracked = execFileSync('git', ['ls-files'], { maxBuffer: 64 * 1024 * 1024 })
    .toString()
    .split('\n')
    .filter(Boolean)

  it('gives every tracked path exactly one group, except the listed empty-in-git paths', () => {
    const none = []
    const several = []
    const ungrouped = []
    for (const path of tracked) {
      const rows = matchingRows(path)
      if (rows.length === 0) none.push(path)
      else if (rows.length > 1) several.push(`${path}: ${rows.join(', ')}`)
      else if (classify(path).group === null) ungrouped.push(path)
    }
    expect(none).toEqual([])
    expect(several).toEqual([])
    expect(ungrouped.filter((path) => !UNGROUPED_PATHS.includes(path))).toEqual([])
  })

  it('uses only groups that exist', () => {
    const keys = new Set(GROUPS.map((g) => g.key))
    for (const path of tracked) {
      const { group } = classify(path)
      if (group !== null) expect(keys.has(group), path).toBe(true)
    }
  })
})
