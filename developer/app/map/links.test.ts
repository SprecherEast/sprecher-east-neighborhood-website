import { describe, expect, it } from 'vitest'

import { FIXTURE_GRAPH, indexIn } from './fixture'
import { buildModel } from './model'
import { connections, editorUrl, fieldTarget, fileLinks, githubUrl } from './links'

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

describe('fileLinks', () => {
  it('opens the exact file on GitHub and, once the checkout folder is saved, in VS Code', () => {
    const links = fileLinks(repository, '/Users/me/code/repo')
    expect(links('src/modules/news/domain/post.ts')).toEqual({
      github: 'https://github.com/Owner/repo/blob/main/src/modules/news/domain/post.ts',
      editor: 'vscode://file/Users/me/code/repo/src/modules/news/domain/post.ts',
    })
  })
  it('opens a section at its heading on GitHub and the file itself in VS Code', () => {
    expect(fileLinks(repository, 'C:\\code\\repo')('docs/a.md#rules')).toEqual({
      github: 'https://github.com/Owner/repo/blob/main/docs/a.md#rules',
      editor: 'vscode://file/C:/code/repo/docs/a.md',
    })
  })
  it('gives no VS Code link until a folder is saved', () => {
    expect(fileLinks(repository, '')('src/a.ts').editor).toBeNull()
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
    expect(connections(model, at('module:news')).children).toEqual([
      at('collection:posts'),
      at('collection:authors'),
    ])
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
