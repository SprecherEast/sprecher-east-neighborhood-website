import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH } from './fixture'
import { plainGraph, plainText } from './plain'

describe('plainText', () => {
  it('drops emphasis, code ticks, link syntax and heading hashes', () => {
    expect(plainText('**Categories** form `one` tree')).toBe('Categories form one tree')
    expect(plainText('See [the guide](https://x.test/a) now')).toBe('See the guide now')
    expect(plainText('## A heading')).toBe('A heading')
    expect(plainText('an *italic* word')).toBe('an italic word')
  })

  it('drops a mark left open where a name was cut short', () => {
    expect(plainText('**Categories form one tre…')).toBe('Categories form one tre…')
  })

  it('keeps words with underscores and plain text as they are', () => {
    expect(plainText('snake_case_name and 2 * 3')).toBe('snake_case_name and 2 * 3')
  })
})

describe('plainGraph', () => {
  it('cleans every name, summary, fact, watch-out and field note, and nothing else', () => {
    const [first, ...rest] = FIXTURE_GRAPH.nodes
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: [
        {
          ...first,
          name: '**Bold** name',
          summary: 'A `code` summary',
          facts: [{ label: '**L**', value: '`v`' }],
          watchOuts: ['**careful**'],
          fields: [{ name: 'f', type: 't', required: false, detail: '`d`', notes: ['**n**'] }],
        },
        ...rest,
      ],
    }
    const [out] = plainGraph(graph).nodes
    expect(out.name).toBe('Bold name')
    expect(out.summary).toBe('A code summary')
    expect(out.facts).toEqual([{ label: 'L', value: 'v' }])
    expect(out.watchOuts).toEqual(['careful'])
    expect(out.fields[0]).toMatchObject({ name: 'f', detail: 'd', notes: ['n'] })
    expect(out.id).toBe(first.id)
  })
})
