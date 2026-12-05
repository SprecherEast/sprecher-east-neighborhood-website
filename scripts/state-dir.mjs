/**
 * The folder for local agent state (hook reminders, the usage ledger): inside the clone's own git
 * folder, so it belongs to the user who owns the clone, is shared by every worktree of that clone,
 * is never committed and goes away with the clone. One place, for the hooks and the scripts alike,
 * with the one way to write a file there safely.
 */
import { execFileSync } from 'node:child_process'
import { closeSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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

/**
 * Writes `text` to `file` through a new file renamed into place, creating the folder. A symlink
 * planted at the file's name is replaced, never written through, and the temporary name is created
 * exclusively, so a symlink planted there makes the write fail instead. Throws on failure, and
 * removes the temporary file it created.
 */
export function writeFileAtomic(file, text) {
  mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  // Created here, so it is ours to remove whatever fails after this line
  const fd = openSync(temporary, 'wx')
  let done = false
  try {
    try {
      writeFileSync(fd, text)
    } finally {
      closeSync(fd)
    }
    renameSync(temporary, file)
    done = true
  } finally {
    if (!done) rmSync(temporary, { force: true })
  }
}
