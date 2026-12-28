import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { GALLERY, INDEX_PATH, navOf, readShowcase } from './showcaseIndex'

const ROOT = path.resolve(__dirname, '../../..')
const index = JSON.parse(fs.readFileSync(path.join(ROOT, INDEX_PATH), 'utf8')) as {
  components: {
    name: string
    usedBy: { files: string[] }
    examples: { items: { name: string }[] } | null
  }[]
}

describe('the showcase as the developer pages read it', () => {
  const groups = readShowcase(ROOT)
  const components = groups.flatMap((group) => group.components)

  it('holds every component of the generated index, and no other', () => {
    expect(components.map((c) => c.name)).toEqual(index.components.map((c) => c.name))
  })

  it('holds every configuration of each component', () => {
    expect(components.map((c) => c.configurations.length)).toEqual(
      index.components.map((c) => c.examples?.items.length ?? 0),
    )
  })

  it('says in one line what each component is', () => {
    const without = components.filter((c) => c.description === '').map((c) => c.name)
    expect(without, 'a component needs a /** … */ comment right above its export').toEqual([])
    for (const { name, description } of components) {
      expect(description, name).not.toMatch(/`|\n|#\d/)
      expect(description, `${name} in American spelling`).not.toMatch(
        /colour|grey|centre|neighbour|favour|behaviour|licence|(organ|real|recogn|custom)is/i,
      )
    }
  })

  it('names every file that uses a component, without the gallery that shows them all', () => {
    const files = index.components.map((c) => c.usedBy.files)
    expect(files.flat().some((file) => file.startsWith(GALLERY))).toBe(true)
    expect(components.map((c) => c.usedBy)).toEqual(
      files.map((used) => used.filter((file) => !file.startsWith(GALLERY))),
    )
  })

  it('takes the first example of a component as its preview', () => {
    expect(components.map((c) => c.preview?.name)).toEqual(
      index.components.map((c) => c.examples?.items[0]?.name),
    )
  })

  it('gives every group, component and configuration an address of its own', () => {
    const ids = groups.flatMap((group) => [
      group.id,
      ...group.components.flatMap((c) => [c.id, ...c.configurations.map(({ id }) => id)]),
    ])
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/)
  })

  it('hands the navigation only names and addresses', () => {
    expect(JSON.stringify(navOf(groups))).not.toMatch(/"(description|file|usedBy|preview)":/)
    expect(navOf(groups).flatMap((g) => g.components)).toHaveLength(components.length)
  })

  it('says what to run when the index is not there', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'showcase-'))
    expect(() => readShowcase(empty)).toThrow(/npm run docs:generate/)
    fs.rmdirSync(empty)
  })
})
