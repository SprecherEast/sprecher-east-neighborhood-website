import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * Decision 0026 records each amendment in its own file under 0026-amendments/, never as a line in
 * the record: two pull requests that each recorded a step edited the same lines and conflicted
 * (#1962). This test keeps the record free of such lines and every amendment findable with its date
 * and the issue or pull request behind it.
 */
const root = path.resolve(import.meta.dirname, '../..')
const decisions = path.join(root, 'docs/architecture/decisions')
const folder = path.join(decisions, '0026-amendments')
const record = fs.readFileSync(path.join(decisions, '0026-architecture-model.md'), 'utf8')
const files = fs.readdirSync(folder).filter((name) => name !== 'README.md')

describe('decision 0026 amendments', () => {
  it('finds the amendment files', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it('are not lines in the record, which points at the folder', () => {
    const lines = record.split('\n').filter((line) => line.startsWith('- **Amended:**'))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('0026-amendments/')
    expect(record).not.toMatch(/- \*\*Amended:\*\* \d{4}-\d{2}-\d{2}/)
  })

  it.each(files)('%s is named by date and says when and by which issue', (name) => {
    const date = name.match(/^(\d{4}-\d{2}-\d{2})-[a-z0-9-]+\.md$/)?.[1]
    expect(date, 'name it YYYY-MM-DD-short-slug.md').toBeDefined()
    const text = fs.readFileSync(path.join(folder, name), 'utf8')
    expect(text).toMatch(/^# \S/)
    expect(text).toContain(`- **Date:** ${date}\n`)
    expect(text).toMatch(/- \*\*Issues and PRs:\*\* #\d+/)
  })
})
