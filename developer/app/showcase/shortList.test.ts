import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { NOT_LISTED } from './offList'
import { countPieces, MAIN_COMPONENTS } from './shortList'

const index = JSON.parse(readFileSync('docs/reference/showcase-index.json', 'utf8')) as {
  components: { name: string }[]
}
const changes = NOT_LISTED.flatMap((group) => [...group.changes])
const placed = [...MAIN_COMPONENTS, ...changes].flatMap(({ pieces }) => [...pieces])

describe('the short list', () => {
  it('places every shared component of the index once, and names none that is gone', () => {
    expect([...placed].sort()).toEqual(index.components.map(({ name }) => name).sort())
  })

  it('gives each main component a name of its own', () => {
    expect(new Set(MAIN_COMPONENTS.map(({ name }) => name)).size).toBe(MAIN_COMPONENTS.length)
  })

  it('counts the pieces of its entries', () => {
    expect(countPieces(MAIN_COMPONENTS) + countPieces(changes)).toBe(placed.length)
  })
})
