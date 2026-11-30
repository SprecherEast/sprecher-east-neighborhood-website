import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { connections, editorUrl, fieldTarget, githubUrl, groupByLayer, noteNode } from './links'

const repository = { owner: 'Owner', name: 'repo' }

describe('githubUrl', () => {
  it('opens a file in the blob view and a folder in the tree view, on main', () => {
    expect(githubUrl(repository, 'src/a/README.md')).toBe(
      'https://github.com/Owner/repo/blob/main/src/a/README.md',
    )
    expect(githubUrl(repository, 'src/modules/events')).toBe(
      'https://github.com/Owner/repo/tree/main/src/modules/events',
    )
  })
  it('encodes characters a path may hold, such as parentheses and brackets', () => {
    expect(githubUrl(repository, 'src/app/(frontend)/[slug]/page.tsx')).toBe(
      'https://github.com/Owner/repo/blob/main/src/app/(frontend)/%5Bslug%5D/page.tsx',
    )
  })
})

describe('editorUrl', () => {
  it('builds a VS Code link from the checkout folder the reader saved', () => {
    expect(editorUrl('/Users/me/code/repo/', 'src/a.ts')).toBe(
      'vscode://file/Users/me/code/repo/src/a.ts',
    )
    expect(editorUrl('C:\\code\\repo', 'src/a.ts')).toBe('vscode://file/C:/code/repo/src/a.ts')
  })
  it('encodes a folder or file name with a space, a hash or a question mark', () => {
    expect(editorUrl('/Users/me/my code/repo#1', 'src/a b.ts')).toBe(
      'vscode://file/Users/me/my%20code/repo%231/src/a%20b.ts',
    )
    expect(editorUrl('C:\\my code\\repo?', 'a.ts')).toBe('vscode://file/C:/my%20code/repo%3F/a.ts')
  })
  it('gives nothing until a folder is saved', () => {
    expect(editorUrl('', 'src/a.ts')).toBeNull()
    expect(editorUrl('   ', 'src/a.ts')).toBeNull()
  })
})

describe('connections', () => {
  const model = buildModel(FIXTURE_GRAPH)
  const at = (id: string) => indexIn(model, id)
  it('splits what a node uses from what uses it, leaving out the tree, and groups by layer', () => {
    const c = connections(model, at('collection:events'))
    expect(c.uses.map((x) => model.nodes[x.other].id)).toEqual(['collection:venues'])
    expect(c.usedBy.map((x) => model.nodes[x.other].id).sort()).toEqual([
      'collection:posts',
      'screen:/events',
    ])
    expect(c.parent).toBe(at('module:events'))
    expect(c.children).toEqual([])
  })
  it('lists the children of a node', () => {
    expect(connections(model, at('module:news')).children).toEqual([at('collection:posts')])
  })
})

describe('noteNode', () => {
  it('is the node itself for a note, and none when no note describes it', () => {
    const model = buildModel(FIXTURE_GRAPH)
    expect(noteNode(model, 0)).toBe(-1)
  })
  it('finds the note that documents a node', () => {
    const graph = {
      ...FIXTURE_GRAPH,
      nodes: [
        ...FIXTURE_GRAPH.nodes,
        {
          ...FIXTURE_GRAPH.nodes[0],
          id: 'note:n',
          type: 'note',
          name: 'Events note',
          path: 'src/n/README.md',
        },
      ],
      edges: [
        ...FIXTURE_GRAPH.edges,
        {
          from: 'note:n',
          to: 'module:events',
          type: 'documents',
          layer: 'docs',
          count: 1,
          via: [],
        },
      ],
    }
    const model = buildModel(graph)
    expect(model.nodes[noteNode(model, indexIn(model, 'module:events'))].id).toBe('note:n')
    expect(model.nodes[noteNode(model, indexIn(model, 'note:n'))].id).toBe('note:n')
  })
})

describe('groupByLayer', () => {
  const model = buildModel(FIXTURE_GRAPH)
  const at = (id: string) => indexIn(model, id)
  it('groups connections by layer in the graph’s layer order, each sorted by name', () => {
    const c = connections(model, at('screen:/events'))
    const groups = groupByLayer(model, c.uses)
    expect(groups.map((g) => g.layer)).toEqual(['code'])
    expect(groups[0].items.map((i) => model.nodes[i.other].name)).toEqual(['events'])
  })
})

describe('fieldTarget', () => {
  const model = buildModel(FIXTURE_GRAPH)
  it('finds the node a field points at from its detail text', () => {
    expect(fieldTarget(model, '→ venues')).toBe(model.index.get('collection:venues'))
    expect(fieldTarget(model, '→ nothing, venues')).toBe(model.index.get('collection:venues'))
  })
  it('is -1 for a field that points nowhere known', () => {
    expect(fieldTarget(model, 'needs-review, update')).toBe(-1)
    expect(fieldTarget(model, '→ ghosts')).toBe(-1)
  })
})
