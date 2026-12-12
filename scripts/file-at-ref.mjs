// A committed file as it was at a git ref, for the checks that let a tracked baseline only shrink
// (`--against origin/main`): the skill evals' baseline and the boundary lint's (#1820).

import { spawnSync } from 'node:child_process'

/**
 * `file` (a path from the repository root) at `ref`: `{ text }`, `{ text: undefined }` when the ref
 * predates the file, or `{ error }` when the ref is missing or does not resolve (never skipped quietly).
 */
export function fileAtRef(root, ref, file) {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  if (!ref || ref.startsWith('--')) return { error: '--against needs a git ref after it' }
  if (git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`).status !== 0) {
    return { error: `--against needs a git ref that resolves, but "${ref}" does not` }
  }
  const shown = git('show', `${ref}:${file}`)
  return { text: shown.status === 0 ? shown.stdout : undefined }
}
