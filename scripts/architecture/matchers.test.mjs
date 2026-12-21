import { describe, expect, it } from 'vitest'

import { RULES, importFact, markOf, rulesBroken } from './model.mjs'

// `package` as the scanner gives it: the name of an outside package, null for a path or an alias
const packageOf = (specifier) =>
  /^[.@/]|^node:/.test(specifier) && !specifier.startsWith('@payloadcms/')
    ? null
    : specifier.split('/')[0]
const imported = (file, specifier, resolved = null) =>
  importFact(file, {
    specifier,
    resolved,
    package: resolved ? null : packageOf(specifier),
    typeOnly: false,
  })
const ids = (fact) => rulesBroken(fact).map((rule) => rule.id)

describe('the rule matchers (record 3.3, steps 3 and 4)', () => {
  it('gives every new or baselined rule a matcher and no enforced rule one', () => {
    const matched = RULES.filter((rule) => rule.match).map((rule) => rule.id)
    expect(matched).toEqual(
      RULES.filter((rule) => rule.status !== 'enforced').map((rule) => rule.id),
    )
  })

  it('marks each rule as the record does: E enforced, B baselined, P partly, N new', () => {
    const mark = (id) => markOf(RULES.find((rule) => rule.id === id))
    expect([mark('G1'), mark('G6'), mark('L7'), mark('L8')]).toEqual(['E', 'B', 'P', 'N'])
  })

  it('leaves out local files the compiler could not resolve', () => {
    expect(imported('src/modules/events/ui/Card.tsx', './card.css')).toBeNull()
  })

  it('counts a build guard for L3 only, which phase three takes out of use cases', () => {
    expect(ids(imported('src/modules/events/application/list.ts', 'server-only'))).toEqual(['L3'])
    expect(ids(imported('src/modules/events/data/queries.ts', 'server-only'))).toEqual([])
    expect(ids(imported('src/modules/events/data/queries.ts', 'next/cache'))).toEqual(['L6'])
  })

  it('reads a resolved file as its place in the model, and a package as its family', () => {
    const fact = imported(
      'src/modules/events/application/a.ts',
      '../data/queries',
      'src/modules/events/data/queries.ts',
    )
    expect(fact.to).toMatchObject({
      group: 'business',
      area: 'events',
      layer: 'data/',
      family: null,
    })
    expect(imported('src/platform/lib/a.ts', 'node:crypto').to.family).toBe('node')
    expect(
      imported('src/payload.config.ts', '@payload-config', 'src/payload.config.ts').to.family,
    ).toBe('payload')
  })

  it('lets the entry files bind the adapter, and counts any other data/ import for L12', () => {
    const from = (entry, target) =>
      ids(imported(`src/modules/events/${entry}`, `./${target}`, `src/modules/events/${target}`))
    expect(from('server.ts', 'data/adapter.ts')).toEqual([])
    expect(from('actions.ts', 'data/adapter.ts')).toEqual([])
    expect(from('server.ts', 'data/queries.ts')).toEqual(['L12'])
    expect(from('actions.ts', 'data/categories.ts')).toEqual(['L12'])
    // cms.ts, Payload's composition root, binds the hooks' flows the same way (#1881)
    expect(from('cms.ts', 'data/adapter.ts')).toEqual([])
    expect(from('cms.ts', 'data/queries.ts')).toEqual(['L12'])
    // Another area's file of the same name is no help to a use case
    expect(
      ids(
        imported(
          'src/modules/news/application/a.ts',
          '../data/adapter',
          'src/modules/news/data/adapter.ts',
        ),
      ),
    ).toEqual(['L4'])
  })

  // L3: platform/service's framework-free entry is open to a use case, its adapters' entry is not (#1837)
  it('counts a layer binding a framework adapter of platform/service, and no entry file', () => {
    const at = (file, resolved) => ids(imported(file, resolved.replace(/^src/, '@'), resolved))
    const useCase = 'src/modules/events/application/a.ts'
    // the folder's entry and each adapter's own file: the matcher holds the folder, not one file
    const adapters = [
      'src/platform/service/next/index.ts',
      'src/platform/service/next/nextBackgroundTasks.ts',
      'src/platform/service/next/requestMemo.ts',
    ]
    for (const adapter of adapters) {
      expect(at(useCase, adapter), adapter).toEqual(['L3'])
      // the same file reached by a relative path is the same resolved path
      const relative = adapter.replace(/^src\/platform/, '../../../platform')
      expect(ids(imported(useCase, relative, adapter)), relative).toEqual(['L3'])
      expect(at('src/modules/events/domain/a.ts', adapter), adapter).toEqual(['L1'])
      // only the entry files bind them: data/, cms/ and ui/ count them as a framework (#1909)
      expect(at('src/modules/accounts/data/session.ts', adapter), adapter).toEqual(['L6'])
      expect(at('src/modules/accounts/cms/users.ts', adapter), adapter).toEqual(['L7'])
      expect(at('src/modules/accounts/ui/LoginForm.tsx', adapter), adapter).toEqual(['L10'])
      expect(at('src/modules/events/server.ts', adapter), adapter).toEqual([])
      expect(at('src/modules/accounts/actions.ts', adapter), adapter).toEqual([])
    }
    expect(at(useCase, 'src/platform/service/index.ts')).toEqual([])
    expect(at(useCase, 'src/platform/service/runUseCase.ts')).toEqual([])
    expect(at(useCase, 'src/platform/service/logServerFailure.ts')).toEqual([])
    expect(at('src/modules/accounts/data/session.ts', 'src/platform/service/index.ts')).toEqual([])
  })

  // L7: a CMS hook that calls Next.js or React itself, instead of announcing through a port (#1765)
  it('counts a Next.js or React import in cms/ for L7', () => {
    const cms = 'src/modules/events/cms/revalidateEvent.ts'
    expect(ids(imported(cms, 'next/cache'))).toEqual(['L7'])
    expect(ids(imported(cms, 'react'))).toEqual(['L7'])
  })

  it('leaves the places L7 allows, and other layers’ framework imports, to their own rules', () => {
    const cms = 'src/modules/events/cms/events.ts'
    const at = (specifier, resolved) => ids(imported(cms, specifier, resolved))
    expect(at('payload')).toEqual([])
    expect(at('@/platform/lib/contentChanged', 'src/platform/lib/contentChanged.ts')).toEqual([])
    // a platform service may call Next.js itself: the hook only reaches it through the service
    expect(
      at('@/platform/payload/expireCacheTag', 'src/platform/payload/expireCacheTag.ts'),
    ).toEqual([])
    expect(at('../domain/cacheTags', 'src/modules/events/domain/cacheTags.ts')).toEqual([])
    expect(ids(imported('src/modules/events/data/queries.ts', 'next/cache'))).toEqual(['L6'])
    expect(ids(imported('src/app/(frontend)/events/page.tsx', 'next/cache'))).toEqual([])
  })

  // G10's one listed exception (#1865): the shell may render the Payload-made parts of public pages
  it("lets the app shell use the adapter kit's site/ folder, and no other kit file (G10)", () => {
    const shell = 'src/app/(frontend)/layout.tsx'
    const at = (file, resolved) => ids(imported(file, `@/${resolved.slice(4, -4)}`, resolved))
    expect(at(shell, 'src/platform/payload/site/AdminBar.client.tsx')).toEqual([])
    expect(at(shell, 'src/platform/payload/roles.ts')).toEqual(['G10'])
    expect(at(shell, 'src/platform/payload/previewCopy/run.ts')).toEqual(['G10'])
    // a name that only starts like the folder is not the folder
    expect(at(shell, 'src/platform/payload/siteMap.ts')).toEqual(['G10'])
    expect(at(shell, 'src/platform/payload/site.ts')).toEqual(['G10'])
    expect(at(shell, 'src/platform/payload/sitex/a.ts')).toEqual(['G10'])
    expect(at(shell, 'src/platform/payload/siteMap/c.ts')).toEqual(['G10'])
    // the folder is still the adapter kit for everyone else the kit is closed to
    expect(
      at('src/modules/news/ui/Card.tsx', 'src/platform/payload/site/AdminBar.client.tsx'),
    ).toEqual(['L10'])
    expect(at('src/platform/ui/Card.tsx', 'src/platform/payload/site/AdminBar.client.tsx')).toEqual(
      ['G7'],
    )
  })

  it('counts nothing from the seed, the permanent exception', () => {
    expect(
      ids(imported('src/endpoints/seed/home.ts', '@/payload-types', 'src/payload-types.ts')),
    ).toEqual([])
  })

  it('names every rule a connection breaks, not only the first', () => {
    const fact = imported(
      'src/modules/site/application/getPageBySlug.ts',
      '@/payload-types',
      'src/payload-types.ts',
    )
    expect(ids(fact)).toEqual(['G9', 'L3'])
  })
})
