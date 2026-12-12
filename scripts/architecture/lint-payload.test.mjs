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
    'refuses a runtime import of %s in a page and in a module’s ui/; a type only in ui/ (L10)',
    async (name) => {
      for (const path of [
        'src/app/(frontend)/example/page.tsx',
        'src/modules/news/ui/Example.tsx',
      ]) {
        expect(await fails(path, `import { v } from '${name}'\nconsole.warn(v)`), path).toBe(true)
      }
      if (name !== '@payload-config') {
        const type = `import type { T } from '${name}'`
        expect(await fails('src/app/(frontend)/example/page.tsx', type)).toBe(false)
        expect(await fails('src/modules/news/ui/Example.tsx', type)).toBe(true)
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
