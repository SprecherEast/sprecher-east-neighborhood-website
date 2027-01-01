import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { NOT_LISTED, countPieces, MAIN_GROUPS } from './shortList'

const index = JSON.parse(readFileSync('docs/reference/showcase-index.json', 'utf8')) as {
  components: { name: string }[]
}
const mains = MAIN_GROUPS.flatMap(({ components }) => [...components])
const changes = NOT_LISTED.flatMap((group) => [...group.changes])
const placed = [...mains, ...changes].flatMap(({ pieces }) => [...pieces])

describe('the short list', () => {
  it('places every shared component of the index once, and names none that is gone', () => {
    expect([...placed].sort()).toEqual(index.components.map(({ name }) => name).sort())
  })

  it('gives each main component a name of its own', () => {
    expect(new Set(mains.map(({ name }) => name)).size).toBe(mains.length)
  })

  it('counts the pieces of its entries', () => {
    expect(countPieces(mains) + countPieces(changes)).toBe(placed.length)
  })
})
