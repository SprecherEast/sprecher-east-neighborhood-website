import { describe, expect, it } from 'vitest'

import { SECTION_TABS_BLOCK_TYPE } from './editorial/blockTypes'
import { countBlocksOfType, countNodes, lexicalRoot, nodesWithin } from './lexicalTree'

const tree = {
  type: 'root',
  children: [
    { type: 'paragraph' },
    { type: 'block', fields: { blockType: 'keyFacts' } },
    { type: 'list', children: [{ type: 'block', fields: { blockType: 'keyFacts' } }] },
  ],
}

describe('lexicalTree', () => {
  it('counts the matching nodes at any depth, the node itself included', () => {
    expect(countNodes(tree, (node) => node.type === 'paragraph')).toBe(1)
    expect(countNodes(tree, (node) => node.type === 'root')).toBe(1)
    expect(countNodes({}, () => true)).toBe(1)
  })

  it('counts inside section tabs too, when told what a node holds', () => {
    const tabs = {
      type: 'root',
      children: [
        { type: 'paragraph' },
        {
          type: 'block',
          fields: {
            blockType: SECTION_TABS_BLOCK_TYPE,
            tabs: [{ panel: { root: { type: 'root', children: [{ type: 'paragraph' }] } } }],
          },
        },
      ],
    }
    const isParagraph = (node: { type?: string }) => node.type === 'paragraph'

    expect(countNodes(tabs, isParagraph)).toBe(1)
    expect(countNodes(tabs, isParagraph, nodesWithin)).toBe(2)
  })

  it('counts the blocks of one type, and only blocks', () => {
    expect(countBlocksOfType(tree, 'keyFacts')).toBe(2)
    expect(countBlocksOfType(tree, 'chart')).toBe(0)
    expect(
      countBlocksOfType({ type: 'paragraph', fields: { blockType: 'keyFacts' } }, 'keyFacts'),
    ).toBe(0)
  })

  it('reads the root of a value, if it has one', () => {
    expect(lexicalRoot({ root: tree } as never)).toBe(tree)
    expect(lexicalRoot(null)).toBeUndefined()
  })
})
