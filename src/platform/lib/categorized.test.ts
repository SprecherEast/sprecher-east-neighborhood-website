import { describe, expect, it } from 'vitest'

import { MAX_CATEGORY_DEPTH, readLineage, type CategoryLineage } from './categorized'
import type { ItemId } from './itemId'

/*
 * The one walk up the category tree every store uses (`readLineage`): each id is asked for once,
 * and a loop, a missing parent or a chain deeper than `MAX_CATEGORY_DEPTH` ends the walk. The
 * contract suite (`testing/categoryStoreContract.ts`) covers what a store gives; this counts what
 * the walk asks of it.
 */

/** A tree of categories by id, each with the id of the one above it (or none). */
type Tree = Record<ItemId, ItemId | null>

/** A `readLevel` over `tree` that notes every level it is asked for. */
function countingReader(tree: Tree) {
  const levels: ItemId[][] = []
  const readLevel = async (ids: readonly ItemId[]): Promise<CategoryLineage[]> => {
    levels.push([...ids])
    return ids.flatMap((id) => {
      const parentId = tree[id]
      return parentId === undefined ? [] : [{ id, parentId, defaultPicture: null }]
    })
  }
  return { readLevel, levels, asked: () => levels.flat() }
}

const idsOf = (found: CategoryLineage[]) => found.map(({ id }) => id).sort()

/** Every id in `asked` appears once. */
const expectEachAskedOnce = (asked: ItemId[]) => expect(asked).toEqual([...new Set(asked)])

describe('readLineage', () => {
  it('ends a loop of three categories, asking each once', async () => {
    const reader = countingReader({ a: 'b', b: 'c', c: 'a' })
    const found = await readLineage(['a'], reader.readLevel)

    expect(idsOf(found)).toEqual(['a', 'b', 'c'])
    expectEachAskedOnce(reader.asked())
    expect(reader.levels).toEqual([['a'], ['b'], ['c']])
  })

  it('ends at a category that is its own parent, asking for it once', async () => {
    const reader = countingReader({ a: 'a' })
    const found = await readLineage(['a'], reader.readLevel)

    expect(found).toEqual([{ id: 'a', parentId: 'a', defaultPicture: null }])
    expect(reader.levels).toEqual([['a']])
  })

  it('asks once for a parent no category has, and leaves it out', async () => {
    const reader = countingReader({ a: 'gone' })
    const found = await readLineage(['a'], reader.readLevel)

    expect(idsOf(found)).toEqual(['a'])
    expect(reader.levels).toEqual([['a'], ['gone']])
  })

  it('stops a chain deeper than the tree’s depth after that many levels of parents', async () => {
    // `level-0` at the bottom, each one's parent the next; two more levels than a walk follows
    const length = MAX_CATEGORY_DEPTH + 3
    const tree: Tree = Object.fromEntries(
      Array.from({ length }, (_, level) => [
        `level-${level}`,
        level + 1 < length ? `level-${level + 1}` : null,
      ]),
    )
    const reader = countingReader(tree)
    const found = await readLineage(['level-0'], reader.readLevel)

    // The category itself, then MAX_CATEGORY_DEPTH levels of parents: one read for each
    const read = Array.from({ length: MAX_CATEGORY_DEPTH + 1 }, (_, level) => `level-${level}`)
    expect(idsOf(found)).toEqual([...read].sort())
    expectEachAskedOnce(reader.asked())
    expect(reader.levels).toEqual(read.map((id) => [id]))
  })

  it('asks once for an id given twice or shared as a parent, and gives each category once', async () => {
    const reader = countingReader({ child: 'parent', sibling: 'parent', parent: null })
    const found = await readLineage(['child', 'sibling', 'child', 'parent'], reader.readLevel)

    expect(found).toHaveLength(3)
    expect(idsOf(found)).toEqual(['child', 'parent', 'sibling'])
    expectEachAskedOnce(reader.asked())
    expect(reader.levels).toEqual([['child', 'sibling', 'parent']])
  })

  it('asks nothing for no ids', async () => {
    const reader = countingReader({})

    expect(await readLineage([], reader.readLevel)).toEqual([])
    expect(reader.levels).toEqual([])
  })
})
