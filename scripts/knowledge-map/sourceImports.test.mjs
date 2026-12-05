import { describe, expect, it } from 'vitest'

import { compilerOptionsOf, isSourceFile, readSourceImports } from './sourceImports.mjs'

const TSCONFIG =
  '{"compilerOptions":{"baseUrl":".","moduleResolution":"bundler","module":"esnext","resolveJsonModule":true,"paths":{"@payload-config":["./src/payload.config.ts"],"react":["./node_modules/@types/react"],"@/*":["./src/*"]}}}'
const files = [
  'src/modules/events/index.ts',
  'src/modules/events/domain/rule.ts',
  'src/modules/events/domain/types.ts',
  'src/modules/events/ui/Card.tsx',
  'src/modules/events/ui/Card.test.tsx',
  'src/modules/events/ui/Card.stories.tsx',
  'src/modules/events/ui/testing/helper.ts',
  'src/platform/lib/index.ts',
  'src/platform/lib/getURL.ts',
  'src/platform/ui/Button.tsx',
  'src/payload.config.ts',
  'src/cssVariables.js',
]
const texts = {
  'src/modules/events/ui/Card.tsx': [
    "import { Button } from '@/platform/ui/Button'",
    "import type { Rule } from '../domain/rule'",
    "import { type Kind, kindOf } from '../domain/types'",
    "import { type OnlyType } from '../domain/types'",
    "import { getURL } from '@/platform/lib'",
    "import { z } from 'zod'",
    "import type { ReactNode } from 'react'",
    "import config from '@payload-config'",
    "import { breakpoints } from '@/cssVariables'",
    "export * from './missing'",
  ].join('\n'),
  'src/modules/events/domain/rule.ts': [
    "import { x } from './types'",
    "import type { y } from './types'",
    "export type { Z } from '../ui/Card'",
    "const lazy = () => import('@/platform/lib/getURL')",
  ].join('\n'),
}
const readWith = (text) => (file) => (file === 'tsconfig.json' ? TSCONFIG : text)
const read = (file) => (file === 'tsconfig.json' ? TSCONFIG : (texts[file] ?? ''))
const byFile = (file) =>
  readSourceImports({ files, read }).find((entry) => entry.file === file)?.imports ?? []
const find = (imports, specifier) => imports.find((i) => i.specifier === specifier)

describe('isSourceFile', () => {
  it('takes application source and skips tests, stories and testing folders', () => {
    expect(isSourceFile('src/modules/events/ui/Card.tsx')).toBe(true)
    expect(isSourceFile('src/modules/events/ui/Card.test.tsx')).toBe(false)
    expect(isSourceFile('src/modules/events/ui/Card.stories.tsx')).toBe(false)
    expect(isSourceFile('src/modules/events/ui/testing/helper.ts')).toBe(false)
    expect(isSourceFile('scripts/x.mjs')).toBe(false)
  })
})

describe('readSourceImports', () => {
  it('reads only source files, in sorted order', () => {
    const entries = readSourceImports({ files, read })
    expect(entries.map((e) => e.file)).toEqual(files.filter(isSourceFile).sort())
    expect(entries.map((e) => e.file)).not.toContain('src/modules/events/ui/Card.test.tsx')
  })

  it('resolves alias and relative imports to the file they name', () => {
    const imports = byFile('src/modules/events/ui/Card.tsx')
    expect(find(imports, '@/platform/ui/Button')).toMatchObject({
      resolved: 'src/platform/ui/Button.tsx',
      package: null,
    })
    expect(find(imports, '../domain/rule').resolved).toBe('src/modules/events/domain/rule.ts')
    expect(find(imports, '@/platform/lib').resolved).toBe('src/platform/lib/index.ts')
    expect(find(imports, '@payload-config').resolved).toBe('src/payload.config.ts')
    expect(find(imports, '@/cssVariables').resolved).toBe('src/cssVariables.js')
  })

  it('names the package of an outside import and resolves nothing', () => {
    const imports = byFile('src/modules/events/ui/Card.tsx')
    expect(find(imports, 'zod')).toMatchObject({ resolved: null, package: 'zod' })
    expect(find(imports, 'react')).toMatchObject({ resolved: null, package: 'react' })
  })

  it('leaves a local path that resolves to no file with neither a file nor a package', () => {
    expect(find(byFile('src/modules/events/ui/Card.tsx'), './missing')).toMatchObject({
      resolved: null,
      package: null,
    })
  })

  it('marks an import type-only when the whole statement, or every name in it, is a type', () => {
    const imports = byFile('src/modules/events/ui/Card.tsx')
    expect(find(imports, '../domain/rule').typeOnly).toBe(true)
    expect(find(imports, 'react').typeOnly).toBe(true)
    expect(find(imports, '@/platform/ui/Button').typeOnly).toBe(false)
    expect(find(imports, 'zod').typeOnly).toBe(false)
  })

  it('counts a specifier once per file, and is type-only only when every statement of it is', () => {
    const imports = byFile('src/modules/events/ui/Card.tsx')
    // `../domain/types` is imported by a mixed statement and a type-only one: a value import exists
    expect(imports.filter((i) => i.specifier === '../domain/types')).toHaveLength(1)
    expect(find(imports, '../domain/types').typeOnly).toBe(false)
    const rule = byFile('src/modules/events/domain/rule.ts')
    expect(find(rule, './types').typeOnly).toBe(false)
  })

  it('reads re-exports and dynamic imports, type re-exports as type-only', () => {
    const rule = byFile('src/modules/events/domain/rule.ts')
    expect(find(rule, '../ui/Card')).toMatchObject({ typeOnly: true })
    expect(find(rule, '@/platform/lib/getURL')).toMatchObject({
      resolved: 'src/platform/lib/getURL.ts',
      typeOnly: false,
    })
  })

  it('reads an inline import type as a type-only import', () => {
    const entries = readSourceImports({
      files: ['src/a.ts', 'src/b.ts'],
      read: readWith(
        [
          "type A = import('payload').Field",
          "type B = typeof import('./b')",
          "const c = import('zod')",
        ].join('\n'),
      ),
    })
    const imports = entries[0].imports
    expect(find(imports, 'payload')).toMatchObject({ package: 'payload', typeOnly: true })
    expect(find(imports, './b')).toMatchObject({ resolved: 'src/b.ts', typeOnly: true })
    expect(find(imports, 'zod').typeOnly).toBe(false)
  })

  it('ignores an import inside a comment or a string', () => {
    const entries = readSourceImports({
      files: ['src/a.ts'],
      read: readWith("// import x from 'zod'\nconst s = \"import y from 'react'\""),
    })
    expect(entries[0].imports).toEqual([])
  })

  it('gives the same answer for the same inputs', () => {
    expect(readSourceImports({ files, read })).toEqual(readSourceImports({ files, read }))
  })

  it('reads the aliases from the project tsconfig, so a renamed alias still resolves', () => {
    const tsconfig = JSON.stringify({
      compilerOptions: {
        baseUrl: '.',
        paths: { '~app/*': ['./src/*'], '#config': ['./src/payload.config.ts'] },
      },
    })
    const entries = readSourceImports({
      files: ['tsconfig.json', 'src/a.ts', 'src/platform/lib/getURL.ts', 'src/payload.config.ts'],
      read: (file) =>
        file === 'tsconfig.json'
          ? tsconfig
          : "import { u } from '~app/platform/lib/getURL'\nimport c from '#config'\nimport old from '@/platform/lib/getURL'",
    })
    const imports = entries.find((e) => e.file === 'src/a.ts').imports
    expect(find(imports, '~app/platform/lib/getURL')).toMatchObject({
      resolved: 'src/platform/lib/getURL.ts',
      package: null,
    })
    expect(find(imports, '#config')).toMatchObject({
      resolved: 'src/payload.config.ts',
      package: null,
    })
    // `@/` is no longer an alias here, so it reads as a scoped package, not a file
    expect(find(imports, '@/platform/lib/getURL')).toMatchObject({ resolved: null })
  })

  it('treats a paths entry that points into node_modules as a package, not a local file', () => {
    const imports = byFile('src/modules/events/ui/Card.tsx')
    expect(find(imports, 'react')).toMatchObject({ package: 'react', resolved: null })
  })

  it('stops with a clear message when tsconfig.json is missing or invalid', () => {
    expect(() => readSourceImports({ files: ['src/a.ts'], read: () => undefined })).toThrow(
      /tsconfig\.json is not in the repository/,
    )
    expect(() => compilerOptionsOf('{ nope')).toThrow(/tsconfig\.json/)
  })
})
