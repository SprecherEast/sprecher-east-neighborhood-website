/**
 * Shared by the skill evals tests (#1716): scratch folders that are removed when the test file
 * finishes, so a test run leaves nothing in the system's temporary folder.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterAll } from 'vitest'

const made = []

/** A new empty folder under the system's temporary folder, removed after the file's tests. */
export function tempDir(prefix = 'skill-evals-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  made.push(dir)
  return dir
}

afterAll(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})
