import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

const { sideEffects = [] } = JSON.parse(read('package.json')) as { sideEffects?: string[] }

/**
 * What the site, its developer pages and its showcase import only for what it does, as
 * `import './styles.scss'` does.
 */
const effectImports = ['src', 'developer', '.storybook'].flatMap((folder) =>
  readdirSync(join(process.cwd(), folder), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .flatMap((file) =>
      Array.from(
        read(join(folder, file)).matchAll(/^import '((?:\.{1,2}|@)\/[^']+)'/gm),
        ([, target]) => target,
      ),
    ),
)

describe('what the build may leave out of a page (#2058)', () => {
  it('says that only style files do something just by being imported', () => {
    expect(sideEffects).toEqual(['*.css', '*.scss'])
  })

  it('names every file imported only for its effect, or the build would drop it', () => {
    expect(effectImports).toContain('./globals.css')
    expect(
      effectImports.filter((file) => !sideEffects.some((glob) => file.endsWith(glob.slice(1)))),
    ).toEqual([])
  })
})
