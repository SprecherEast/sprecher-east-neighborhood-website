import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { readPayloadUses } from './payloadUses.mjs'

const CMS = 'src/modules/news/cms/hook.ts'

/** The uses read from one file's text, with no compiler program (literal names only). */
const usesOf = (text, file = CMS) => readPayloadUses({ files: [file], read: () => text })

/** A compiler program over files in memory, rooted at `/repo`, so the checker can read types. */
function programOver(texts) {
  const options = { noLib: true, strict: true, target: ts.ScriptTarget.ESNext }
  const host = ts.createCompilerHost(options)
  const at = (name) => texts[name.replace(/^\/repo\//, '')]
  host.getSourceFile = (name, version) =>
    at(name) === undefined ? undefined : ts.createSourceFile(name, at(name), version, true)
  host.fileExists = (name) => at(name) !== undefined
  host.readFile = at
  return ts.createProgram({
    rootNames: Object.keys(texts).map((file) => `/repo/${file}`),
    options,
    host,
  })
}

describe('readPayloadUses', () => {
  it('finds each call of a Local API operation on a payload, with its line', () => {
    const text = [
      'export async function run(req) {',
      "  await req.payload.find({ collection: 'users', where: {} })",
      "  await payload.update({ collection: 'posts', id: 1, data: {} })",
      '}',
    ].join('\n')
    expect(usesOf(text).filter((use) => use.kind === 'payload-call')).toEqual([
      { file: CMS, line: 2, kind: 'payload-call', operation: 'payload.find', slugs: ['users'] },
      { file: CMS, line: 3, kind: 'payload-call', operation: 'payload.update', slugs: ['posts'] },
    ])
  })

  it('counts any call on the database adapter or the job queue, and a global by its slug', () => {
    const text = [
      "req.payload.db.updateOne({ collection: 'passkeys', where: {}, data: {} })",
      "payload.jobs.queue({ task: 'x' })",
      "payload.findGlobal({ slug: 'header' })",
    ].join('\n')
    const calls = usesOf(text).filter((use) => use.kind === 'payload-call')
    expect(calls.map((use) => [use.operation, use.slugs])).toEqual([
      ['payload.db.updateOne', ['passkeys']],
      ['payload.jobs.queue', []],
      ['payload.findGlobal', ['header']],
    ])
  })

  it('does not count logging, a method of something else, or a reference passed along', () => {
    const text = [
      "req.payload.logger.warn('x')",
      'list.find((x) => x)',
      'const find = payload.find.bind(payload)',
    ].join('\n')
    expect(usesOf(text)).toEqual([])
  })

  it('finds an object shaped as Local API arguments, outside any call too', () => {
    const text = [
      "export const byHash = (hash) => ({ collection: 'oauth-tokens', where: { hash }, depth: 0 })",
      'export const byId = (id) => ({ id, overrideAccess: true })',
      'export type Row = { collection: string; where: string }',
      "export const item = { collection: 'posts', id: 3 }",
    ].join('\n')
    expect(usesOf(text).map((use) => [use.kind, use.line])).toEqual([
      ['payload-query', 1],
      ['payload-query', 2],
    ])
  })

  it('leaves out tests and files that are not application source', () => {
    const text = "payload.find({ collection: 'users' })"
    expect(usesOf(text, 'src/modules/news/cms/hook.test.ts')).toEqual([])
    expect(usesOf(text, 'scripts/x.mjs')).toEqual([])
  })

  it('reads the content types a call names from their types: a variable, a type parameter, a spread or a call result', () => {
    const texts = {
      [CMS]: [
        "type Target = 'pages' | 'posts'",
        'declare const payload: { findByID(a: object): void; update(a: object): void }',
        'export const read = <T extends Target>(collection: T) => payload.findByID({ collection, id: 1 })',
        "const KINDS = { event: 'events', post: 'posts' } as const",
        'type Kind = (typeof KINDS)[keyof typeof KINDS]',
        'export const write = (collection: Kind) => payload.update({ collection, id: 1 })',
        'export const any = (collection: string) => payload.update({ collection, id: 1 })',
        "const common = { collection: 'events' as const, depth: 0 }",
        'export const spread = () => payload.update({ ...common, id: 1 })',
        "const byId = (id: number) => ({ collection: 'users' as const, id })",
        'export const call = () => payload.findByID(byId(3))',
      ].join('\n'),
    }
    const uses = readPayloadUses({
      files: [CMS],
      read: (file) => texts[file],
      program: programOver(texts),
      root: '/repo',
    })
    expect(uses.map((use) => use.slugs)).toEqual([
      ['pages', 'posts'],
      ['events', 'posts'],
      [],
      ['events'],
      ['users'],
    ])
  })
})
