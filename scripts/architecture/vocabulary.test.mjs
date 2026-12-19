import { describe, expect, it } from 'vitest'

import { AREAS, GROUPS, LAYERS, PACKAGE_FAMILIES, packageFamily } from './model.mjs'

describe('the tables', () => {
  it('has the eight groups in the record', () => {
    expect(GROUPS.map((g) => g.name)).toEqual([
      'Business areas',
      'App shell',
      'Shared kernel',
      'Design system',
      'Platform services',
      'External systems and libraries',
      'Governance',
      'Delivery',
    ])
  })

  it('has the nine business areas with their subdomain', () => {
    expect(AREAS.map((a) => a.folder)).toEqual([
      'events',
      'news',
      'agents',
      'site',
      'directory',
      'contact',
      'roadmap',
      'accounts',
      'verification',
    ])
    expect(AREAS.filter((a) => a.subdomain === 'core').map((a) => a.folder)).toEqual([
      'events',
      'news',
      'agents',
    ])
  })

  it('has the five layers, the four entry files and the address file', () => {
    expect(LAYERS.map((l) => l.folder)).toEqual([
      'domain/',
      'application/',
      'data/',
      'cms/',
      'ui/',
      'index.ts',
      'server.ts',
      'actions.ts',
      'cms.ts',
      'paths.ts',
    ])
  })

  it('sorts packages into the families, other last', () => {
    expect(PACKAGE_FAMILIES.at(-1).key).toBe('other')
    expect(packageFamily('payload')).toBe('payload')
    expect(packageFamily('next/cache')).toBe('nextjs')
    expect(packageFamily('react')).toBe('react')
    expect(packageFamily('zod')).toBe('pure')
    expect(packageFamily('clsx')).toBe('ui-library')
    expect(packageFamily('node:crypto')).toBe('node')
    for (const builtin of ['crypto', 'path', 'fs/promises', 'url', 'node:fs']) {
      expect(packageFamily(builtin), builtin).toBe('node')
    }
    expect(packageFamily('date-fns')).toBe('other')
  })

  it('matches a package name whole, not as a prefix', () => {
    for (const name of [
      'payloadx',
      'lexicalfoo',
      'clsx-foo',
      'tailwind-merger',
      'lucide-reactive',
    ]) {
      expect(packageFamily(name), name).toBe('other')
    }
    for (const name of ['payload/shared', 'lexical', '@lexical/react', 'clsx', 'lucide-react']) {
      expect(packageFamily(name), name).not.toBe('other')
    }
  })
})
