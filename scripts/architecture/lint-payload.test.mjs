import { readFileSync } from 'node:fs'

import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { boundariesConfig, pick } from '../../eslint.boundaries.config.mjs'
import {
  ENTRY_FILE_NAMES,
  LAYER_FOLDER_NAMES,
  PACKAGE_FAMILIES,
  PAYLOAD_SOURCES,
  matchesSources,
  packageFamily,
} from './model.mjs'

const policies = boundariesConfig.rules['boundaries/dependencies'][1].policies
const messageOf = (p) => p.message ?? ''

describe('one definition of Payload', () => {
  it('is one glob list on the payload family, with the config alias', () => {
    expect(PAYLOAD_SOURCES).toEqual([
      'payload',
      '@payloadcms/*',
      'lexical',
      '@lexical/*',
      '@payload-config',
    ])
    expect(PACKAGE_FAMILIES.find((f) => f.key === 'payload').sources).toBe(PAYLOAD_SOURCES)
  })

  it('has a family match that agrees with the list on names, subpaths and near misses', () => {
    const inside = [
      'payload',
      'payload/shared',
      '@payloadcms/ui',
      '@payloadcms/richtext-lexical/client',
      'lexical',
      'lexical/selection',
      '@lexical/react',
      '@payload-config',
    ]
    const outside = [
      'payloadcms',
      'payload-x',
      'lexical-x',
      '@payloadcmsx/ui',
      '@lexical',
      '@payload-config-x',
      'next',
      'react',
      'zod',
    ]
    for (const s of inside) {
      expect(packageFamily(s), s).toBe('payload')
      expect(matchesSources(PAYLOAD_SOURCES, s), s).toBe(true)
    }
    for (const s of outside) {
      expect(packageFamily(s), s).not.toBe('payload')
      expect(matchesSources(PAYLOAD_SOURCES, s), s).toBe(false)
    }
  })

  it('is what the lint reads: no second Payload list or alias literal in the config', () => {
    const text = readFileSync('eslint.boundaries.config.mjs', 'utf8')
    expect(text).not.toContain('PAYLOAD_PACKAGE_SOURCES')
    expect(text).not.toContain("'@payload-config'")
    expect(JSON.stringify(policies)).toContain(JSON.stringify(PAYLOAD_SOURCES))
  })

  const eslint = new ESLint({ cwd: process.cwd() })
  const fails = async (filePath, source) => {
    const [r] = await eslint.lintText(`${source}\nexport const x = 1\n`, { filePath })
    return r.messages.some((m) => m.ruleId === 'boundaries/dependencies')
  }
  it.each(['lexical', '@lexical/react', '@payloadcms/ui', 'payload', '@payload-config'])(
    'refuses a runtime import of %s in a page and in a module’s ui/, not a type',
    async (name) => {
      for (const path of [
        'src/app/(frontend)/example/page.tsx',
        'src/modules/news/ui/Example.tsx',
      ]) {
        expect(await fails(path, `import { v } from '${name}'\nconsole.warn(v)`), path).toBe(true)
      }
      if (name !== '@payload-config') {
        expect(
          await fails('src/modules/news/ui/Example.tsx', `import type { T } from '${name}'`),
        ).toBe(false)
      }
    },
  )
  it('lets a module’s data/ import it at runtime', async () => {
    expect(
      await fails(
        'src/modules/news/data/example.ts',
        "import { v } from 'lexical'\nconsole.warn(v)",
      ),
    ).toBe(false)
  })
})

describe('the fail-loud check for names missing from the model', () => {
  it('throws, naming each unknown name', () => {
    expect(() => pick(LAYER_FOLDER_NAMES, ['domain', 'domian', 'uii'])).toThrow(
      'Not in the architecture model: domian, uii',
    )
    expect(() => pick(ENTRY_FILE_NAMES, ['server', 'main'])).toThrow(
      /Not in the architecture model: main/,
    )
  })
  it('returns a glob of the names it was given', () => {
    expect(pick(LAYER_FOLDER_NAMES, ['domain'])).toBe('domain')
    expect(pick(LAYER_FOLDER_NAMES, ['data', 'ui'])).toBe('{data,ui}')
  })
})

describe('the config built from the model, against a saved copy of the one on main', () => {
  const saved = JSON.parse(
    readFileSync('scripts/architecture/fixtures/boundaries-policies.main.json', 'utf8'),
  )
  const isFrameworkPolicy = (p) => messageOf(p).startsWith('The domain imports no framework')
  const isRuntimePayloadPolicy = (p) => messageOf(p).startsWith('Runtime Payload only')
  const isStillQueryingPolicy = (p) => p.from?.file?.categories === 'still-querying-payload'
  const unchanged = (list) =>
    list.filter(
      (p) => !isFrameworkPolicy(p) && !isRuntimePayloadPolicy(p) && !isStillQueryingPolicy(p),
    )
  const current = policies.filter((p) => !/\(G8\)|G9\)|G6\)/.test(messageOf(p)))

  it('keeps every other policy exactly as it was, in order', () => {
    expect(unchanged(current)).toEqual(unchanged(saved))
  })

  it('changes the Payload policies only by the full list and the alias moving into it', () => {
    const [was] = saved.filter(isRuntimePayloadPolicy)
    const [now] = current.filter(isRuntimePayloadPolicy)
    expect(was.disallow[0].to.module.source).toEqual(['payload', '@payloadcms/*'])
    expect(was.disallow[1].dependency.source).toBe('@payload-config')
    expect(now.disallow[0].to.module.source).toEqual(PAYLOAD_SOURCES)
    expect(now.disallow[1].dependency.source).toEqual(PAYLOAD_SOURCES)
    expect({ ...now, disallow: null }).toEqual({ ...was, disallow: null })
    // The routes still querying Payload are allowed exactly what the policy above refuses
    expect(current.find(isStillQueryingPolicy).allow).toEqual(now.disallow)
  })

  it('changes the domain framework policy only by the full list and by counting type-only imports', () => {
    const [was] = saved.filter(isFrameworkPolicy)
    const [now] = current.filter(isFrameworkPolicy)
    expect(was.disallow.dependency).toEqual({ kind: 'value' })
    // No kind filter: type-only imports count, and the alias is matched as a source
    expect(JSON.stringify(now.disallow)).not.toContain('"kind"')
    expect(now.disallow).toContainEqual({
      to: { module: { source: ['next', 'react', 'react-dom'] } },
    })
    expect(now.disallow).toContainEqual({ dependency: { source: PAYLOAD_SOURCES } })
    expect(now.disallow).toContainEqual({ to: { module: { source: PAYLOAD_SOURCES } } })
    expect(now.from).toEqual(was.from)
  })

  it('adds exactly the new policies', () => {
    expect(policies.length - saved.length).toBe(5)
  })
})
