import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { markReminded, remindedFile, remindedNotes } from './io.mjs'
import {
  BEHAVIOR_REMINDER_KEY,
  behaviorReminder,
  inspect,
  knowledgeReminder,
  parseCommands,
  readCommit,
  shouldFormat,
  shouldLint,
} from './rules.mjs'

const reason = (command) => inspect(command).reason

describe('parseCommands', () => {
  it('splits at operators and removes quotes', () => {
    expect(parseCommands(`git add -A && git commit -m "a; b" | cat`)).toEqual([
      ['git', 'add', '-A'],
      ['git', 'commit', '-m', 'a; b'],
      ['cat'],
    ])
  })
})

describe('forbidden commands', () => {
  it.each([
    'gh pr merge 12 --squash --admin',
    'gh pr merge --admin 12',
    'gh api -X PUT repos/o/r/pulls/1/merge-async -f bypass_rules=true',
    `echo '{"bypass_rules": true}' | gh api repos/o/r/pulls/1/merge --input -`,
    'git push origin main',
    'git push origin +main',
    'git push -f origin HEAD:main',
    'git push origin main:main',
    'git push origin HEAD:refs/heads/main',
    'git push origin :main',
    'git push --delete origin main',
    'git push origin "main"',
    "git push origin 'main'",
    'git -C ../wt push origin main',
    'cd x && git push origin master',
  ])('refuses %s', (command) => {
    expect(reason(command)).toMatch(/change-workflow/)
  })

  it.each([
    'gh pr merge 12 --squash',
    'gh api -X PUT repos/o/r/pulls/1/merge-async -F bypass_rules=false',
    'git push origin agent/C-Builder/446-hooks',
    'git push origin feature/main',
    'git push origin fix-main-menu',
    'git push --force-with-lease origin HEAD',
    'git fetch origin main',
    'git rebase origin/main',
    'git checkout --detach origin/main',
    'git commit -m "never run gh pr merge --admin or push to main"',
  ])('allows %s', (command) => {
    expect(reason(command)).toBeNull()
  })

  it.each([
    'claude -p "do it" --dangerously-skip-permissions',
    'claude --allow-dangerously-skip-permissions -p x',
    'claude -p x --permission-mode bypassPermissions',
    'claude -p x --permission-mode=bypassPermissions',
    '/usr/local/bin/claude -p x --dangerously-skip-permissions',
    'npx @anthropic-ai/claude-code -p x --dangerously-skip-permissions',
    'cd wt && claude -p x --dangerously-skip-permissions',
    'npx -y @anthropic-ai/claude-code -p x --dangerously-skip-permissions',
    'npx @anthropic-ai/claude-code@latest --dangerously-skip-permissions',
    'npx --package=@anthropic-ai/claude-code@2 claude -p x --dangerously-skip-permissions',
    'time claude -p x --dangerously-skip-permissions',
    'time -p claude -p x --dangerously-skip-permissions',
    'npx --yes --package @anthropic-ai/claude-code claude -p x --dangerously-skip-permissions',
    'FOO=1 claude -p x --dangerously-skip-permissions',
    'env claude -p x --dangerously-skip-permissions',
    'env -u HOME FOO=1 claude -p x --dangerously-skip-permissions',
    'timeout 600 claude -p x --dangerously-skip-permissions',
    'timeout -k 5 -s KILL 10m claude -p x --dangerously-skip-permissions',
    'nohup claude -p x --dangerously-skip-permissions',
    'exec claude -p x --dangerously-skip-permissions',
    'command claude -p x --dangerously-skip-permissions',
    'nice -n 5 claude -p x --dangerously-skip-permissions',
    'bash -c "claude -p x --dangerously-skip-permissions"',
    `sh -lc 'cd wt && claude -p x --permission-mode bypassPermissions'`,
  ])('refuses a run that skips the permission checks: %s', (command) => {
    expect(reason(command)).toMatch(/permission/)
  })

  it.each([
    'claude -p x --permission-mode dontAsk --allowedTools "Read"',
    'grep -rn -- --dangerously-skip-permissions docs',
    'git commit -m "never use --dangerously-skip-permissions"',
    'echo "claude --dangerously-skip-permissions"',
    'claude-code-router -p x --dangerously-skip-permissions',
    'npx claude-code-router -p x --dangerously-skip-permissions',
    'npx @anthropic-ai/claude-code-router@1 --dangerously-skip-permissions',
    'toString claude -p x --dangerously-skip-permissions',
    'constructor claude -p x --dangerously-skip-permissions',
    'timeout 600 claude -p x --permission-mode dontAsk',
    'bash -c "echo claude --dangerously-skip-permissions"',
  ])('allows %s', (command) => {
    expect(reason(command)).toBeNull()
  })

  it('leaves a push that names no branch to the caller, which checks the current one', () => {
    expect(inspect('git push').barePush).toBe(true)
    expect(inspect('git push -u origin').barePush).toBe(true)
    expect(inspect('git push origin HEAD').barePush).toBe(false)
  })
})

describe('readCommit', () => {
  it('sees when the commit stages everything itself', () => {
    expect(readCommit(['-am', 'x']).all).toBe(true)
    expect(readCommit(['-a', '-m', 'x']).all).toBe(true)
    expect(readCommit(['--all', '-m', 'x']).all).toBe(true)
  })

  it('reads a message as a message', () => {
    expect(readCommit(['-m', 'fix -a flag']).all).toBe(false)
    expect(readCommit(['-m', '-a']).all).toBe(false)
    expect(readCommit(['--message', 'all']).all).toBe(false)
  })

  it('is found through `git -C`', () => {
    expect(inspect('git -C ../wt commit -am x').commits).toEqual([{ all: true }])
  })
})

describe('file filters', () => {
  it('formats source and docs, lints only code', () => {
    expect(shouldFormat('src/a.tsx')).toBe(true)
    expect(shouldFormat('docs/a.md')).toBe(true)
    expect(shouldFormat('public/a.png')).toBe(false)
    expect(shouldLint('src/a.ts')).toBe(true)
    expect(shouldLint('docs/a.md')).toBe(false)
  })
})

describe('knowledge reminder', () => {
  const mapJson = JSON.stringify([
    { note: 'src/modules/events/README.md', paths: ['src/modules/events/**'] },
  ])
  const remind = (file, options = {}) =>
    knowledgeReminder({
      file,
      mapJson,
      reminded: new Set(),
      noteExists: () => true,
      noteChanged: () => false,
      ...options,
    })

  it('reminds when a mapped file is edited and its note is unchanged', () => {
    const found = remind('src/modules/events/domain/upcoming.ts')
    expect(found.note).toBe('src/modules/events/README.md')
    expect(found.message).toMatch(/src\/modules\/events\/README\.md/)
    expect(found.message).toMatch(/Behavior change: none/)
  })

  it('stays quiet when the note changed, it is the note, or the file is a test or unmapped', () => {
    const file = 'src/modules/events/domain/upcoming.ts'
    expect(remind(file, { noteChanged: () => true })).toBeNull()
    expect(remind('src/modules/events/README.md')).toBeNull()
    expect(remind('src/modules/events/domain/upcoming.test.ts')).toBeNull()
    expect(remind('src/modules/news/domain/x.ts')).toBeNull()
  })

  it('stays quiet about a map entry whose note does not exist, as the CI check does', () => {
    expect(remind('src/modules/events/domain/upcoming.ts', { noteExists: () => false })).toBeNull()
  })

  it('reminds once per module: not again for a note already reminded', () => {
    const reminded = new Set(['src/modules/events/README.md'])
    expect(remind('src/modules/events/ui/Card.tsx', { reminded })).toBeNull()
  })

  it('throws on a map it cannot read, for the hook to ignore', () => {
    expect(() => remind('src/a.ts', { mapJson: '{' })).toThrow()
  })
})

describe('behavior reminder (#770)', () => {
  const remind = (file, options = {}) =>
    behaviorReminder({ file, reminded: new Set(), docChanged: () => false, ...options })

  it('reminds when a file that can change behavior is edited and no doc changed yet', () => {
    const found = remind('scripts/deploy.mjs')
    expect(found.note).toBe(BEHAVIOR_REMINDER_KEY)
    expect(found.message).toMatch(/Behavior change: none/)
    expect(found.message).toMatch(/scripts\/deploy\.mjs/)
  })

  it('stays quiet for tests, docs, lockfiles and generated types', () => {
    for (const file of [
      'src/a.test.ts',
      'e2e/home.spec.ts',
      'docs/project.md',
      'package-lock.json',
      'src/payload-types.ts',
    ]) {
      expect(remind(file)).toBeNull()
    }
  })

  it('stays quiet once a doc changed, and once reminded in the session', () => {
    expect(remind('src/a.ts', { docChanged: () => true })).toBeNull()
    expect(remind('src/a.ts', { reminded: new Set([BEHAVIOR_REMINDER_KEY]) })).toBeNull()
  })

  it('does not ask the repository about a file it would stay quiet about', () => {
    const docChanged = () => {
      throw new Error('asked')
    }
    expect(remind('src/a.test.ts', { docChanged })).toBeNull()
  })
})

describe('reminders kept per session', () => {
  let dir
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }))

  it('remembers a note for the same session only', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'reminded-'))
    expect(remindedNotes('s1', dir).size).toBe(0)
    markReminded('s1', 'a.md', dir)
    markReminded('s1', 'b.md', dir)
    expect([...remindedNotes('s1', dir)]).toEqual(['a.md', 'b.md'])
    expect(remindedNotes('s2', dir).size).toBe(0)
  })

  it('creates its folder', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'reminded-'))
    const state = path.join(dir, 'a', 'b')
    markReminded('s1', 'a.md', state)
    expect([...remindedNotes('s1', state)]).toEqual(['a.md'])
  })

  it('never writes through a symlink planted at the state file', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'reminded-'))
    const victim = path.join(dir, 'victim.txt')
    writeFileSync(victim, 'keep me')
    symlinkSync(victim, remindedFile('s1', dir))
    markReminded('s1', 'a.md', dir)
    expect(readFileSync(victim, 'utf8')).toBe('keep me')
    expect([...remindedNotes('s1', dir)]).toEqual(['a.md'])
  })

  it('never writes through a symlink planted at the temporary name either', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'reminded-'))
    const victim = path.join(dir, 'victim.txt')
    writeFileSync(victim, 'keep me')
    symlinkSync(victim, `${remindedFile('s1', dir)}.${process.pid}.tmp`)
    markReminded('s1', 'a.md', dir)
    expect(readFileSync(victim, 'utf8')).toBe('keep me')
  })
})
