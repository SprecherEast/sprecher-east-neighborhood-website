/**
 * Static checks of the planning playbook: the two process docs, the skills that point at them, the
 * load map row that makes them load, and the manual test's dry-run section. They keep every
 * section a skill or doc links to real, keep each file short, and keep the playbook free of
 * issue numbers and dates, which go stale (the owner's rule for anything written from a conversation).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { LIMITS } from './agent-context-limits.mjs'
import { parseLoadMap } from './agent-context-maps.mjs'
import { buildRules } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')

const MODEL = 'docs/process/planning-model.md'
const PLAYBOOK = 'docs/process/grooming-playbook.md'
const SKILLS = [
  '.agents/skills/chief-of-staff/SKILL.md',
  '.agents/skills/project-tracking/SKILL.md',
]
const MANUAL_TEST = 'docs/process/chief-of-staff-manual-test.md'
const WATCH_LIST = 'docs/process/watch-list.md'

/** GitHub's heading anchor: lowercase, punctuation dropped, spaces to hyphens. */
const slug = (heading) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-')

const anchors = (file) =>
  new Set(
    [...read(file).matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => slug(match[1].replace(/`/g, ''))),
  )

/** Every relative markdown link in a file, as { target, anchor }. */
const links = (file) =>
  [...read(file).matchAll(/\]\(([^)\s#]+\.md)(?:#([^)\s]+))?\)/g)].map((match) => ({
    target: path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1])),
    anchor: match[2],
  }))

describe.each([MODEL, PLAYBOOK, 'docs/process/weekly-review.md'])('%s', (file) => {
  const text = read(file)

  it('stays within the size a rule that loads on demand may have', () => {
    expect(text.length).toBeLessThan(LIMITS.ruleFileCharacters)
  })

  it('holds principles only: no issue numbers, no dates', () => {
    expect(text, 'an issue or PR number').not.toMatch(/(^|[\s(])#\d+/m)
    expect(text.replace(/https?:\/\/\S+/g, ''), 'a date').not.toMatch(/\b20\d\d-\d\d-\d\d\b/)
  })

  it('links only to files and sections that exist', () => {
    for (const { target, anchor } of links(file)) {
      expect(fs.existsSync(path.join(root, target)), `${target} exists`).toBe(true)
      if (anchor) expect(anchors(target), `${target}#${anchor}`).toContain(anchor)
    }
  })
})

describe('the planning model', () => {
  const text = read(MODEL)

  it.each([
    'Milestone',
    'Epic',
    'Issue and sub-issue',
    'Flow',
    'Labels and fields',
    'Dependencies',
    'Which layer?',
    'Anti-patterns',
    'Templates',
    'Sources',
  ])('has a "%s" section', (heading) => {
    expect(anchors(MODEL)).toContain(slug(heading))
  })

  it('says where GitHub differs from Jira', () => {
    expect(text).toMatch(/one level/i)
    expect(text).toMatch(/one per issue/i)
    expect(text).toMatch(/repository/i)
  })

  it('cites the official GitHub Docs and the agile references it relies on', () => {
    const sources = text.slice(text.indexOf('## Sources'))
    for (const url of [
      'docs.github.com/en/issues/using-labels-and-milestones-to-track-work/about-milestones',
      'docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues',
      'docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-issue-dependencies',
      'docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/managing-issue-fields-in-your-organization',
      'docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/managing-issue-types-in-an-organization',
      'atlassian.com/agile/project-management/epics-stories-themes',
      'scrumguides.org/scrum-guide.html',
      'kanbanguides.org',
      'INVEST',
    ]) {
      expect(sources, url).toContain(url)
    }
  })
})

describe('continuous flow', () => {
  const REVIEW = 'docs/process/weekly-review.md'
  const RULE = 'docs/process/project-management.md'
  const markdown = (dir) =>
    fs
      .readdirSync(path.join(root, dir))
      .filter((name) => name.endsWith('.md'))
      .map((name) => `${dir}/${name}`)
  /** Vendored skills are third-party; their "iterations" are loops in JavaScript. */
  const ownSkills = fs
    .readdirSync(path.join(root, '.agents/skills'))
    .filter((name) => !name.startsWith('vercel-'))
    .map((name) => `.agents/skills/${name}/SKILL.md`)
  const SPRINT_FREE = [
    'AGENTS.md',
    ...markdown('docs/process'),
    ...markdown('docs/roles'),
    ...markdown('.claude/agents'),
    ...ownSkills,
    '.claude/skills/project-tracking/SKILL.md',
    'docs/product/roadmap.md',
  ]

  it('keeps sprints out of the process docs, skills, role guides and AGENTS.md, except the note that they were dropped', () => {
    expect(SPRINT_FREE.length).toBeGreaterThan(30)
    for (const file of SPRINT_FREE) {
      const lines = read(file)
        .split('\n')
        .filter((line) => /sprint|iteration/i.test(line))
        .filter((line) => !/dropped sprints/i.test(line))
      expect(lines, file).toEqual([])
    }
  })

  it('has the weekly review, which reads GitHub by REST and says what it cannot measure', () => {
    const text = read(REVIEW)
    expect(text).toMatch(/gh api/)
    expect(text).toMatch(/cannot measure/i)
    expect(text).toMatch(/token/i)
    expect(text, 'it reads the friction notes in [STEP] comments').toMatch(/\[STEP\]/)
  })

  it('links the weekly review from the chief of staff skill', () => {
    expect(links('.agents/skills/chief-of-staff/SKILL.md').map((link) => link.target)).toContain(
      REVIEW,
    )
  })

  it('keeps the closed-issues query in one place, with paging and without pull requests', () => {
    const holders = [...new Set([...SPRINT_FREE, REVIEW])].filter((file) =>
      read(file).includes('state=closed&since'),
    )
    expect(holders).toEqual(['.agents/skills/project-tracking/SKILL.md'])
    const query = read(holders[0])
      .split('\n')
      .filter((line) => /state=closed&since/.test(line))
    expect(query.join('\n')).toMatch(/--paginate/)
    expect(read(holders[0])).toMatch(/select\(\.pull_request \| not\)/)
    expect(links(REVIEW).map((link) => link.target)).toContain(
      '.agents/skills/project-tracking/SKILL.md',
    )
  })

  it('states the Kanban position once, in the planning model, and the weekly review links to it', () => {
    const holders = (pattern) =>
      [...new Set([...SPRINT_FREE, REVIEW])].filter((file) =>
        pattern.test(read(file).replace(/\s+/g, ' ')),
      )
    expect(holders(/track neither/i)).toEqual([MODEL])
    expect(holders(/no fixed meeting cadence/i)).toEqual([MODEL])
    expect(
      links(REVIEW).filter((link) => link.target === MODEL && link.anchor === 'flow'),
    ).not.toHaveLength(0)
  })

  it('has a weekly review trigger at the start of a chief of staff session, defined once', () => {
    const skill = read('.agents/skills/chief-of-staff/SKILL.md')
    const start = skill.slice(skill.indexOf('## 1. Start of session'), skill.indexOf('## 2. Groom'))
    expect(start).toMatch(/weekly review/i)
    expect(start).not.toMatch(/Three things/)
    expect(start).toMatch(/weekly-review\.md#/)
    expect(read(REVIEW)).toMatch(/issues\/comments\?since=/)
    expect(skill).not.toMatch(/issues\/comments\?since=/)
  })

  it('gives the weekly review report a home on GitHub that the due check reads', () => {
    const review = read(REVIEW).replace(/\s+/g, ' ')
    const report = review.slice(
      review.indexOf('## The report'),
      review.indexOf('## When one is due'),
    )
    expect(report).toMatch(/comment on the open issue that holds the previous review/)
    expect(report).toMatch(/standing `process` issue/)
    expect(report).toMatch(/the GitHub comment is what counts/)
    expect(report).not.toMatch(/with none named, in the chat/)
    const due = review.slice(review.indexOf('## When one is due'))
    expect(due).toMatch(/where the report is posted/)
    expect(due).toMatch(/issues\/comments\?since=/)
  })

  it('links from workflows and scripts into docs headings that exist', () => {
    const files = [
      ...fs.readdirSync(path.join(root, '.github/workflows')).map((n) => `.github/workflows/${n}`),
      ...fs
        .readdirSync(path.join(root, '.github/scripts'))
        .filter((n) => n.endsWith('.mjs') && !n.includes('.test.'))
        .map((n) => `.github/scripts/${n}`),
      ...fs
        .readdirSync(path.join(root, 'scripts'))
        .filter((n) => n.endsWith('.mjs') && !n.includes('.test.'))
        .map((n) => `scripts/${n}`),
    ]
    for (const file of files) {
      for (const [, target, anchor] of read(file).matchAll(/(docs\/[\w/.-]+\.md)#([\w-]+)/g)) {
        expect(fs.existsSync(path.join(root, target)), `${file} -> ${target}`).toBe(true)
        expect(anchors(target), `${file} -> ${target}#${anchor}`).toContain(anchor)
      }
    }
  })

  it('keeps how-we-work under the length limit', () => {
    expect(read(RULE).split('\n').length).toBeLessThan(250)
  })

  it('writes the session handoff rule once, and the worker and chief of staff point to it', () => {
    expect(anchors(RULE)).toContain('session-handoff')
    for (const file of ['docs/roles/worker.md', '.agents/skills/chief-of-staff/SKILL.md']) {
      const found = links(file).filter((link) => link.target === RULE)
      expect(
        found.map((link) => link.anchor),
        file,
      ).toContain('session-handoff')
    }
  })

  it('has a handoff a session on another device can continue from', () => {
    const text = read(RULE)
    const rule = text.slice(
      text.indexOf('## Session handoff'),
      text.indexOf('## Definition of Ready'),
    )
    expect(rule, 'commit and push first').toMatch(/commit(s)? and push(es)?/i)
    expect(rule, 'the claim form claimBranch reads').toMatch(/Branch: `/)
    expect(rule, 'when nothing was posted').toMatch(/posted nothing/i)
  })
})

describe('the grooming playbook', () => {
  it.each([
    'Modes: apply and propose',
    'Board moves: entry and exit criteria',
    'Backlog to Ready',
    'Ready to In progress',
    'In progress to In review',
    'In review to Done',
    'Reopen',
    'Park',
    'Triggers',
    'The sweep',
    'Report format',
    'Retro-organization',
  ])('has a "%s" section', (heading) => {
    expect(anchors(PLAYBOOK)).toContain(slug(heading))
  })

  it('says the dry run changes nothing and apply makes only approved changes', () => {
    const text = read(PLAYBOOK)
    expect(text).toMatch(/dry run[^.]*changes nothing/i)
    expect(text).toMatch(/only[^.]*approved/i)
  })

  it('applies routine grooming directly and proposes closing, scope, structure and rules', () => {
    const text = read(PLAYBOOK)
    const modes = text.slice(text.indexOf('## Modes'), text.indexOf('## Board moves'))
    const [applied, proposed] = modes.split('- **Proposed')
    for (const word of ['labels', 'priority and size', '`ready` label']) {
      expect(applied, word).toContain(word)
    }
    for (const word of ['Closing', 'acceptance criteria', 'milestone', 'rule']) {
      expect(proposed, word).toContain(word)
    }
  })

  it('watches for drift and repeated failures in the sweep', () => {
    const text = read(PLAYBOOK)
    expect(text).toContain('### Drift and repeated failures')
    expect(links(PLAYBOOK).map((link) => link.target)).toContain(WATCH_LIST)
  })

  it('covers the duplicate, stale and orphan checks', () => {
    const text = read(PLAYBOOK)
    for (const word of ['Duplicates', 'Stale', 'Orphans', 'Missing fields', 'Wrong layer']) {
      expect(text, word).toContain(word)
    }
  })
})

describe('what points at the playbook', () => {
  it.each(SKILLS)('%s links both documents and the sections it relies on', (skill) => {
    const found = links(skill)
    expect(found.map((link) => link.target)).toEqual(expect.arrayContaining([MODEL, PLAYBOOK]))
    for (const { target, anchor } of found) {
      expect(fs.existsSync(path.join(root, target)), `${target} exists`).toBe(true)
      if (anchor) expect(anchors(target), `${target}#${anchor}`).toContain(anchor)
    }
  })

  it('has a chief of staff section for the sweep and the retro-organization', () => {
    const skill = read('.agents/skills/chief-of-staff/SKILL.md')
    expect(skill).toMatch(/^## \d+\. Grooming sweep/m)
    expect(skill).toMatch(/retro-organization/i)
  })

  it('has a load map row for each document, so they load when the work touches them', () => {
    const entries = parseLoadMap(read('docs/guidelines/README.md'))
    for (const doc of [MODEL, PLAYBOOK]) {
      const entry = entries.find((item) => item.source === doc)
      expect(entry, `${doc} has a row`).toBeTruthy()
      expect(entry.paths).toContain('.agents/skills/chief-of-staff/**')
    }
  })

  it('produces a generated rule for each, since the rules are built, not committed', () => {
    const { rules } = buildRules(root)
    for (const name of ['planning-model', 'grooming-playbook']) {
      expect(rules.has(`.claude/rules/generated/docs--process--${name}.md`)).toBe(true)
    }
  })

  it('links how-we-work to both documents', () => {
    const targets = links('docs/process/project-management.md').map((link) => link.target)
    expect(targets).toEqual(expect.arrayContaining([MODEL, PLAYBOOK]))
  })
})

describe('the watch list', () => {
  const text = read(WATCH_LIST)

  it('stays within the size a rule that loads on demand may have and names no threshold', () => {
    expect(text.length).toBeLessThan(LIMITS.ruleFileCharacters)
    expect(text).not.toMatch(/\d+\s*(%|percent|ms|seconds|minutes)/i)
  })

  it('says who watches each row: a check, the chief of staff, or nobody yet', () => {
    const rows = text
      .split('\n')
      .filter((line) => /^\| [A-Z]/.test(line) && !/^\| Watch/.test(line))
    expect(rows.length).toBeGreaterThan(20)
    for (const row of rows) expect(row, row).toMatch(/\| (Check|Chief of staff|Not yet)\s*\|$/)
  })

  it('cites its sources and links only to files and sections that exist', () => {
    for (const source of ['dora.dev', 'sre.google', 'anthropic.com', 'developers.openai.com']) {
      expect(text, source).toContain(source)
    }
    for (const { target, anchor } of links(WATCH_LIST)) {
      expect(fs.existsSync(path.join(root, target)), `${target} exists`).toBe(true)
      if (anchor) expect(anchors(target), `${target}#${anchor}`).toContain(anchor)
    }
  })

  it('has a load map row and is read from the chief of staff skill at the start of a session', () => {
    expect(read('docs/guidelines/README.md')).toContain('(../process/watch-list.md)')
    const skill = '.agents/skills/chief-of-staff/SKILL.md'
    expect(links(skill).map((link) => link.target)).toContain(WATCH_LIST)
    expect(read(skill)).toMatch(/status=failure&event=pull_request/)
  })
})

describe('the manual test', () => {
  const text = read(MANUAL_TEST)

  it('has a dry-run grooming section with how to start the session', () => {
    expect(anchors(MANUAL_TEST)).toContain('dry-run-grooming')
    const section = text.slice(text.indexOf('## Dry-run grooming'))
    expect(section).toMatch(/new session/i)
    expect(section).toMatch(/repository/i)
    expect(section).toMatch(/dry-run grooming report/i)
    expect(section).toMatch(/no changes/i)
  })
})
