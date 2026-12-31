import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { GALLERY, INDEX_PATH, navOf, readShowcase } from './showcaseIndex'

const BRITISH =
  /colour|grey|centre|neighbour|favour|behaviour|licence|(organ|real|recogn|custom)is/i
const ROOT = path.resolve(__dirname, '../../..')
const index = JSON.parse(fs.readFileSync(path.join(ROOT, INDEX_PATH), 'utf8')) as {
  components: {
    name: string
    usedBy: { files: string[] }
    examples: { items: { name: string }[] } | null
  }[]
}

afterEach(() => vi.unstubAllEnvs())

describe('the showcase as the developer pages read it', () => {
  const groups = readShowcase(ROOT)
  const components = groups.flatMap((group) => group.components)

  it('holds every component of the generated index, and no other', () => {
    expect(components.map((c) => c.name)).toEqual(index.components.map((c) => c.name))
  })

  it('holds every configuration of each component', () => {
    expect(components.map((c) => c.examples.length)).toEqual(
      index.components.map((c) => c.examples?.items.length ?? 0),
    )
  })

  it('says in one line what each component is', () => {
    const without = components.filter((c) => c.description === '').map((c) => c.name)
    expect(without, 'a component needs a /** … */ comment right above its export').toEqual([])
    for (const { name, description } of components) {
      expect(description, name).not.toMatch(/`|\n|#\d/)
    }
  })

  it('is in American spelling, in what it says of a component and of its properties', () => {
    const british = components.flatMap(({ name, description, properties }) =>
      [{ name: '', description }, ...properties]
        .filter((said) => BRITISH.test(said.description))
        .map((said) => `${name} ${said.name}: ${said.description}`),
    )
    expect(british).toEqual([])
  })

  it('names every file that uses a component, without the gallery that shows them all', () => {
    const files = index.components.map((c) => c.usedBy.files)
    expect(files.flat().some((file) => file.startsWith(GALLERY))).toBe(true)
    expect(components.map((c) => c.usedBy)).toEqual(
      files.map((used) => used.filter((file) => !file.startsWith(GALLERY))),
    )
  })

  it('gives every group, component and configuration an address of its own', () => {
    const ids = groups.flatMap((group) => [
      group.id,
      ...group.components.flatMap((c) => [c.id, ...c.examples.map(({ id }) => id)]),
    ])
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/)
  })

  it('leads into the folder a preview is served from, where the router would not add it', () => {
    vi.stubEnv('DEVELOPER_BASE_PATH', '/developer-preview')
    const read = readShowcase(ROOT).flatMap((group) => group.components)
    const hrefs = (name: string) => read.find((c) => c.name === name)
    expect(hrefs('Button')?.href).toBe('/showcase/button/')
    expect(hrefs('Button')?.examples[0].href).toBe(
      '/developer-preview/showcase/button/#button--default',
    )
    expect(hrefs('ButtonRow')?.href).toBe('/developer-preview/showcase/actions/#button-row')
  })

  it('hands the navigation only names and addresses', () => {
    expect(JSON.stringify(navOf(groups))).not.toMatch(
      /"(description|file|usedBy|properties|source)":/,
    )
    expect(navOf(groups).flatMap((g) => g.components)).toHaveLength(components.length)
  })

  it('says what to run when the index is not there', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'showcase-'))
    expect(() => readShowcase(empty)).toThrow(/npm run docs:generate/)
    fs.rmdirSync(empty)
  })
})
