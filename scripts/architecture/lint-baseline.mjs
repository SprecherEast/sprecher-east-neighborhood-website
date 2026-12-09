/**
 * The boundary lint's baseline only shrinks (#1820, decision 0026 section 2.4). Today's breaks of the
 * import rules sit in ESLint's own bulk suppressions file. ESLint fails a new break in any file and a
 * fixed break the file still lists, but `--suppress-all` would add a new break to the file without a
 * word, so this check fails when the file grew since a git ref (a new file, or a higher count), and
 * when it lists a file of an area on its port (PORTED_AREAS), which has no exceptions.
 *
 *   node scripts/architecture/lint-baseline.mjs --against origin/main
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { PORTED_AREAS } from './model.mjs'

export const BASELINE_FILE = 'eslint-suppressions.json'

/** `[{ file, rule, before, after }]`: every count in `now` higher than in `earlier` (0 when absent). */
export function baselineGrowth(now, earlier) {
  return Object.entries(now).flatMap(([file, rules]) =>
    Object.entries(rules).flatMap(([rule, { count }]) => {
      const before = earlier[file]?.[rule]?.count ?? 0
      return count > before ? [{ file, rule, before, after: count }] : []
    }),
  )
}

/** The files of `baseline` inside an area on its port. */
export const portedEntries = (baseline, areas = PORTED_AREAS) =>
  Object.keys(baseline).filter((file) =>
    areas.some((area) => file.startsWith(`src/modules/${area}/`)),
  )

/** The baseline at `ref`: `{ baseline }`, `{ baseline: undefined }` when it had none, or `{ error }`. */
function baselineAt(root, ref) {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  if (!ref || ref.startsWith('--')) return { error: '--against needs a git ref after it' }
  if (git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`).status !== 0)
    return { error: `--against needs a git ref that resolves, but "${ref}" does not` }
  const shown = git('show', `${ref}:${BASELINE_FILE}`)
  return { baseline: shown.status === 0 ? JSON.parse(shown.stdout) : undefined }
}

/** Runs the check in `root` and returns the exit code. */
export function main({ argv, root, out = console.log }) {
  const file = path.join(root, BASELINE_FILE)
  const now = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  const problems = portedEntries(now).map(
    (f) => `${BASELINE_FILE} lists ${f}, in an area on its port: fix the break instead`,
  )
  const at = argv.indexOf('--against')
  if (at !== -1) {
    const earlier = baselineAt(root, argv[at + 1])
    if (earlier.error) problems.push(earlier.error)
    for (const g of earlier.baseline ? baselineGrowth(now, earlier.baseline) : []) {
      problems.push(
        `${BASELINE_FILE} grew for ${g.file} (${g.rule}: ${g.before} to ${g.after}): the baseline only shrinks, so fix the new break instead (docs/architecture/README.md#the-baseline)`,
      )
    }
  }
  if (problems.length === 0) {
    const count = Object.values(now).reduce(
      (sum, rules) => sum + Object.values(rules).reduce((n, r) => n + r.count, 0),
      0,
    )
    out(
      `Boundary lint baseline: ${count} known breaks in ${Object.keys(now).length} files, none new`,
    )
    return 0
  }
  problems.forEach((p) => out(p))
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  process.exitCode = main({ argv: process.argv.slice(2), root })
}
