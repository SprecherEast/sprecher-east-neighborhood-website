import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * The Claude client in migrations after the review connections (#2044): the reviewer's and the
 * scout's clients carry Claude redirect addresses too, so a migration that finds "the Claude
 * client" by them alone (`CLAUDE_CLIENTS`, `WITH_CLAUDE_REDIRECT`) would widen those two. Every
 * later one uses `OWNERS_CLAUDE_CLIENTS`, which leaves them out (its query is checked in
 * `src/payload.config.reviewConnectionsMigration.test.ts`). A source scan, so it fails before the
 * migration runs anywhere.
 */

const REVIEW_CONNECTIONS = '20261214_223214_review_connections.ts'

describe('every migration after the review connections', () => {
  const MIGRATIONS = path.join(process.cwd(), 'src', 'migrations')
  /** A name that finds the Claude client by its redirect addresses alone, which matches these two. */
  const UNSAFE = /\b(?:CLAUDE_CLIENTS|WITH_CLAUDE_REDIRECT)\b/
  const sourceOf = (file: string) => readFileSync(path.join(MIGRATIONS, file), 'utf8')
  const migrationFiles = readdirSync(MIGRATIONS).filter((file) => /^\d{8}_\d{6}_.+\.ts$/.test(file))

  it('finds the Claude client with OWNERS_CLAUDE_CLIENTS, never with the earlier names', () => {
    const later = migrationFiles.filter((file) => file > REVIEW_CONNECTIONS)
    expect(later.filter((file) => UNSAFE.test(sourceOf(file)))).toEqual([])
  })

  it('would catch one: the earlier migrations that grant to the Claude client use those names', () => {
    const earlier = migrationFiles.filter((file) => file < REVIEW_CONNECTIONS)
    expect(earlier.filter((file) => UNSAFE.test(sourceOf(file)))).toEqual([
      '20261202_075615_publish_on_request.ts',
      '20261205_034752_run_reports.ts',
    ])
    expect(UNSAFE.test('OWNERS_CLAUDE_CLIENTS')).toBe(false)
  })
})
