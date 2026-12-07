import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'

import { RULES } from '../architecture/model.mjs'
import { readAdapterExports } from './adapterExports.mjs'
import { buildFindings } from './findings.mjs'

/*
 * An area's adapter file exports only its adapter (rule L12, #1777): the entry files may import that
 * one data/ file, so anything else it exported would be a raw data/ read the exemption lets through.
 */
const FILE = 'src/modules/events/data/adapter.ts'
const HEADER = [
  "import type { EventsAdapter } from '../domain/ports'",
  "import type { Other } from './types'",
  "import { findEventPage } from './queries'",
].join('\n')
const scan = (body, file = FILE) =>
  readAdapterExports({ files: [file], read: () => `${HEADER}\n${body}\n` })

describe('the exports an adapter file may not have', () => {
  it('accepts one constant typed by an adapter type from its ports', () => {
    expect(scan('export const eventsAdapter: EventsAdapter<never> = {} as never')).toEqual([])
  })

  it.each([
    ["export { findEventPage } from './queries'", 're-export'],
    ["export * from './queries'", 're-export'],
    ['export { findEventPage }', 'export list'],
    ['export default findEventPage', 'default export'],
    ['export const raw = findEventPage', 'raw'],
    ['export const other: Other = findEventPage', 'other'],
    ['export let eventsAdapter: EventsAdapter<never> = {} as never', 'eventsAdapter'],
    ['export function findPage() {}', 'findPage'],
  ])('finds %s', (body, name) => {
    expect(scan(body)).toEqual([{ file: FILE, line: 4, name }])
  })

  it('finds a second adapter: the file exports exactly one value', () => {
    const one = 'export const eventsAdapter: EventsAdapter<never> = {} as never'
    expect(scan(`${one}\nexport const second: EventsAdapter<never> = {} as never`)).toEqual([
      { file: FILE, line: 5, name: 'second' },
    ])
  })

  it('reads only the adapter file of each area', () => {
    expect(scan('export const raw = 1', 'src/modules/events/data/queries.ts')).toEqual([])
    expect(scan('export const raw = 1', 'src/modules/events/data/nested/adapter.ts')).toEqual([])
  })

  it('counts each one as L12 under its area', () => {
    const adapterExports = scan("export { findEventPage } from './queries'")
    const findings = buildFindings({
      sources: [],
      payloadUses: [],
      contentTypes: { nodes: [], edges: [] },
      adapterExports,
    })
    expect(findings).toEqual([
      expect.objectContaining({
        rule: 'L12',
        file: FILE,
        area: 'events',
        target: 'export re-export',
      }),
    ])
    expect(RULES.find((r) => r.id === 'L12').title).toContain('data/adapter.ts')
  })

  // Every area's adapter file, so the next area on its port is gated without editing this test
  const files = execFileSync('git', ['ls-files', '-z', '--', 'src/modules'], { encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
  const read = (file) => fs.readFileSync(file, 'utf8')
  const adapters = files.filter((file) => /^src\/modules\/[^/]+\/data\/adapter\.ts$/.test(file))

  it('finds the adapter files, Events’ among them', () => {
    expect(adapters).toContain(FILE)
  })

  it('finds nothing in any area’s adapter file as it stands', () => {
    expect(readAdapterExports({ files, read })).toEqual([])
  })
})
