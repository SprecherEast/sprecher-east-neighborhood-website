import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { main, parseOptions, readMeasured } from './js-budget.mjs'

describe('parseOptions', () => {
  it('reads the three ways to run it', () => {
    expect(parseOptions([])).toMatchObject({ command: 'both', write: false })
    expect(parseOptions(['measure', '--out', 'm.json'])).toMatchObject({
      command: 'measure',
      out: 'm.json',
    })
    expect(parseOptions(['check', '--measured', 'm.json'])).toMatchObject({
      command: 'check',
      measured: 'm.json',
    })
  })

  it('refuses a mistyped option instead of ignoring it', () => {
    expect(() => parseOptions(['--wirte'])).toThrow("Unknown option '--wirte'")
  })

  it('refuses an unknown command, an option with no file, and check with nothing to check', () => {
    expect(() => parseOptions(['mesure'])).toThrow('unknown command mesure')
    expect(() => parseOptions(['--out'])).toThrow()
    expect(() => parseOptions(['check'])).toThrow('check needs --measured')
    expect(() => parseOptions(['measure', '--write'])).toThrow('measure takes only --out')
  })
})

describe('readMeasured', () => {
  it('reads page sizes and refuses an empty or broken measurement', () => {
    expect(readMeasured('{"/": 1200}', 'm.json')).toEqual({ '/': 1200 })
    expect(() => readMeasured('{}', 'm.json')).toThrow('holds no measured pages')
    expect(() => readMeasured('', 'm.json')).toThrow('m.json is not JSON')
    expect(() => readMeasured('{"/": "big"}', 'm.json')).toThrow('/ has no size')
  })
})

describe('main', () => {
  let root
  let lines
  const log = (line) => lines.push(line)
  const budgetFile = () => path.join(root, 'scripts/js-budget.json')
  const budgets = () => JSON.parse(fs.readFileSync(budgetFile(), 'utf8')).routes
  const measuredFile = (measured) => {
    const file = path.join(root, 'measured.json')
    fs.writeFileSync(file, JSON.stringify(measured))
    return file
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'js-budget-'))
    fs.mkdirSync(path.join(root, 'scripts'))
    fs.writeFileSync(
      budgetFile(),
      JSON.stringify({ marginPercent: 2, notGated: {}, routes: { '/': 102, '/faq': 300 } }),
    )
    lines = []
  })
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  it('passes with 0 when every page is within its budget', async () => {
    const file = measuredFile({ '/': 100_000, '/faq': 299_000 })
    expect(await main(['check', '--measured', file], root, log)).toBe(0)
    expect(lines.at(-1)).toBe('JavaScript budget: passed, 2 pages within budget')
  })

  it('fails with 1 when a page is over its budget', async () => {
    const file = measuredFile({ '/': 102_001, '/faq': 299_000 })
    expect(await main(['check', '--measured', file], root, log)).toBe(1)
    expect(lines.at(-1)).toBe('JavaScript budget: failed, 1 over budget')
  })

  it('writes: adds, lowers, and never raises', async () => {
    const file = measuredFile({ '/': 101_500, '/faq': 200_000, '/new': 10_000 })
    expect(await main(['--write', '--measured', file], root, log)).toBe(0)
    expect(budgets()).toEqual({ '/': 102, '/faq': 204, '/new': 11 })
    const written = JSON.parse(fs.readFileSync(budgetFile(), 'utf8'))
    expect(written.marginPercent).toBe(2)
    expect(written.notGated).toEqual({})
  })

  it('saves a measurement with --out', async () => {
    const out = path.join(root, 'out.json')
    const file = measuredFile({ '/': 100_000, '/faq': 299_000 })
    expect(await main(['--measured', file, '--out', out], root, log)).toBe(0)
    expect(JSON.parse(fs.readFileSync(out, 'utf8'))).toEqual({ '/': 100_000, '/faq': 299_000 })
  })

  it('refuses to measure when .next holds no analyzed build, and says how to make one', async () => {
    await expect(main(['measure'], root, log)).rejects.toThrow('npm run build -- --analyze')
  })
})
