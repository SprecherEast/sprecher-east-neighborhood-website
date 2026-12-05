/**
 * The folder for local agent state (hook reminders, the usage ledger): inside the clone's own git
 * folder, so it belongs to the user who owns the clone, is shared by every worktree of that clone,
 * is never committed and goes away with the clone. One place, for the hooks and the scripts alike.
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'

/** `<git common dir>/sprecher-east` for the checkout that holds `dir`, or null outside git */
export function stateDir(dir) {
  try {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return common ? path.join(path.resolve(dir, common), 'sprecher-east') : null
  } catch {
    return null
  }
}
