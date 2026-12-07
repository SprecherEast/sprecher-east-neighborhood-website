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

  it('finds nothing in the Events adapter as it stands', () => {
    const read = (file) => fs.readFileSync(file, 'utf8')
    expect(readAdapterExports({ files: [FILE], read })).toEqual([])
  })
})
