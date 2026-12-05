/**
 * Proof for the guideline on writing rules (#1622, part of #1590): editing a guideline, a skill, a
 * role guide or a note loads it, it sits in the load map, it meets the limits it states, and what
 * it states is what the checks enforce. The published limits live in one module and are enforced
 * by `npm run agent-context`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { BUDGET_TOKENS, countTokens, loadedFor, run } from './agent-context.mjs'
import {
  LIMITS,
  SOURCES,
  limitProblems,
  skillFrontmatterProblems,
} from './agent-context-limits.mjs'
import { parseLoadMap } from './agent-context-maps.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const GUIDELINE = 'docs/guidelines/writing-rules.md'
const text = fs.readFileSync(path.join(root, GUIDELINE), 'utf8')
const built = buildRules(root)
const rule = `${GENERATED_DIR}/${ruleName(GUIDELINE)}`
const loads = (file) => loadedFor(built.rules, file).some(({ rule: name }) => name === rule)

describe('the load map row', () => {
  it('lists the guideline with globs', () => {
    const entry = parseLoadMap(
      fs.readFileSync(path.join(root, 'docs/guidelines/README.md'), 'utf8'),
    ).find(({ source }) => source === GUIDELINE)
    expect(entry?.paths.length).toBeGreaterThan(0)
    expect(built.problems).toEqual([])
  })

  it.each([
    'docs/guidelines/security.md',
    '.agents/skills/write-code/SKILL.md',
    'docs/roles/worker.md',
    'src/modules/events/README.md',
    'docs/knowledge/note-template.md',
    GUIDELINE,
  ])('editing %s loads it', (file) => {
    expect(loads(file)).toBe(true)
  })

  it.each(['src/modules/news/ui/PostCard.tsx', 'scripts/a.mjs', '.github/workflows/ci.yml'])(
    'editing %s does not load it',
    (file) => {
      expect(loads(file)).toBe(false)
    },
  )
})

describe('the guideline follows itself', () => {
  it('is within the published limits for a file that loads on demand', () => {
    expect(text.length).toBeLessThan(LIMITS.ruleFileCharacters)
    expect(text.split('\n').length).toBeLessThan(LIMITS.alwaysLoadedLines)
  })

  it('states every limit, with its number and whether it is published, recommended or ours', () => {
    const figures = [
      `${LIMITS.alwaysLoadedLines} lines`,
      `${LIMITS.skillLines} lines`,
      `${LIMITS.skillTokens.toLocaleString('en-US')} tokens`,
      `${LIMITS.ruleFileCharacters.toLocaleString('en-US')} characters`,
    ]
    for (const figure of figures) expect(text, figure).toContain(figure)
    for (const kind of ['Published', 'Recommended', 'Ours']) expect(text, kind).toContain(kind)
    expect(text).toContain('BUDGET_TOKENS')
  })

  it('calls only the hard cut-off published, and the line and token figures recommended', () => {
    const row = (figure) => text.split('\n').find((line) => line.includes(figure)) ?? ''
    expect(row(`${LIMITS.ruleFileCharacters.toLocaleString('en-US')} characters`)).toContain(
      'Published',
    )
    for (const figure of [
      `${LIMITS.alwaysLoadedLines} lines`,
      `${LIMITS.skillLines} lines`,
      `${LIMITS.skillTokens.toLocaleString('en-US')} tokens`,
    ]) {
      expect(row(figure), figure).toContain('Recommended')
      expect(row(figure), figure).not.toContain('Published')
    }
  })

  it('says the strictest figure applies everywhere', () => {
    expect(text).toMatch(/strictest figure applies everywhere/)
  })

  it('gives the review an owner and a cadence by pointing at the weekly review', () => {
    const review = text.slice(text.indexOf('## Review'))
    expect(review).toContain('process/weekly-review.md')
    expect(review).toMatch(/every week/)
    const weekly = fs.readFileSync(path.join(root, 'docs/process/weekly-review.md'), 'utf8')
    expect(weekly).toContain('writing-rules.md#review')
  })

  it('measures a split by what an edit loads of what it does not need, and records it', () => {
    expect(text).not.toMatch(/typical edit must not\s+load more/)
    expect(text).toMatch(/must not make an edit load more of what it does not need/)
    expect(text).toMatch(/Record the measured numbers in the pull request/)
  })

  it('links every source it cites', () => {
    for (const url of Object.values(SOURCES)) expect(text, url).toContain(url)
  })

  it('holds principles only: no issue numbers, no dates', () => {
    expect(text, 'an issue or PR number').not.toMatch(/(^|[\s(])#\d+/m)
    expect(text.replace(/https?:\/\/\S+/g, ''), 'a date').not.toMatch(/\b20\d\d-\d\d-\d\d\b/)
  })

  it('does not restate the blanket line limit', () => {
    expect(text).not.toMatch(/\b250\b/)
  })

  it('has its links resolve to files that exist', () => {
    for (const [, target] of text.matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)) {
      expect(fs.existsSync(path.join(root, path.dirname(GUIDELINE), target)), target).toBe(true)
    }
  })
})

describe('the skills section (#1715)', () => {
  const section = text.slice(
    text.indexOf('## Skills'),
    text.indexOf('## How to add or split a part'),
  )

  it('links the three official sources and holds only our additions', () => {
    expect(section).not.toBe('')
    for (const key of ['skills', 'skillsOverview', 'skillsBestPractices']) {
      expect(section, key).toContain(SOURCES[key])
    }
  })

  it('asks for reasons, allows a prohibition only for a hazard with its alternative, and wants evals', () => {
    expect(section).toMatch(/reason/i)
    expect(section).toMatch(/real hazard/)
    expect(section).toMatch(/alternative/)
    expect(section).toContain('evals/evals.json')
    expect(section).toContain('evals/trigger-evals.json')
    expect(section).toContain('npm run skill-evals')
  })
})

describe('the places that stated the blanket limit point to the guideline', () => {
  it.each(['docs/guidelines/README.md', 'docs/guidelines/where-knowledge-lives.md'])(
    '%s links it and states no 250-line limit',
    (file) => {
      const body = fs.readFileSync(path.join(root, file), 'utf8')
      expect(body).toContain('writing-rules.md')
      expect(body).not.toMatch(/250 lines/)
    },
  )
})

describe('the checks enforce the published limits', () => {
  const lines = (count) => Array.from({ length: count }, () => 'x').join('\n')
  const problems = (input) =>
    limitProblems({ rules: new Map(), skills: new Map(), startup: [], countTokens, ...input })

  it('passes at each limit', () => {
    expect(
      problems({
        rules: new Map([['r.md', 'x'.repeat(LIMITS.ruleFileCharacters)]]),
        skills: new Map([['s/SKILL.md', lines(LIMITS.skillLines)]]),
        startup: [{ file: 'AGENTS.md', lines: LIMITS.alwaysLoadedLines }],
      }),
    ).toEqual([])
  })

  it('fails a rule over the character limit', () => {
    const found = problems({
      rules: new Map([['r.md', 'x'.repeat(LIMITS.ruleFileCharacters + 1)]]),
    })
    expect(found).toHaveLength(1)
    expect(found[0]).toContain('r.md')
  })

  it('fails a skill over the line limit and one over the token limit', () => {
    const long = problems({ skills: new Map([['s/SKILL.md', lines(LIMITS.skillLines + 1)]]) })
    expect(long[0]).toContain('s/SKILL.md')
    const heavy = problems({
      skills: new Map([
        ['t/SKILL.md', Array(LIMITS.skillTokens).fill('tokens are many').join(' ')],
      ]),
    })
    expect(heavy[0]).toContain('t/SKILL.md')
  })

  it('fails an always-loaded file over its line limit', () => {
    const found = problems({
      startup: [{ file: 'AGENTS.md', lines: LIMITS.alwaysLoadedLines + 1 }],
    })
    expect(found[0]).toContain('AGENTS.md')
  })

  it('holds for this repository, and the first layer is within its own budget', () => {
    const result = run(root)
    expect(result.problems).toEqual([])
    expect(result.total).toBeLessThanOrEqual(BUDGET_TOKENS)
  })
})

describe('skill front matter follows the Agent Skills specification (#1719)', () => {
  const check = (dir, frontmatter) =>
    skillFrontmatterProblems(new Map([[`.agents/skills/${dir}/SKILL.md`, frontmatter]]))
  const ok = { name: 'pdf-processing', description: 'Extracts text. Use when handling PDFs.' }

  it('passes a name that matches its folder and a description within the limit', () => {
    expect(check('pdf-processing', ok)).toEqual([])
    expect(check('pdf-processing', { ...ok, description: 'x'.repeat(1024) })).toEqual([])
  })

  it.each([
    ['a name unlike its folder', 'other', ok],
    ['an upper-case name', 'PDF', { ...ok, name: 'PDF' }],
    ['a name with a doubled hyphen', 'pdf--x', { ...ok, name: 'pdf--x' }],
    ['a name starting with a hyphen', '-pdf', { ...ok, name: '-pdf' }],
    ['a name over 64 characters', 'a'.repeat(65), { ...ok, name: 'a'.repeat(65) }],
    ['no description', 'pdf-processing', { name: 'pdf-processing' }],
    [
      'a description over 1024 characters',
      'pdf-processing',
      { ...ok, description: 'x'.repeat(1025) },
    ],
    [
      'a compatibility over 500 characters',
      'pdf-processing',
      { ...ok, compatibility: 'x'.repeat(501) },
    ],
    ['an empty compatibility', 'pdf-processing', { ...ok, compatibility: '' }],
    ['a compatibility that is not text', 'pdf-processing', { ...ok, compatibility: ['git'] }],
    ['no front matter at all', 'pdf-processing', null],
  ])('fails %s, naming the file and the specification', (_, dir, frontmatter) => {
    const found = check(dir, frontmatter)
    expect(found).toHaveLength(1)
    expect(found[0]).toContain(`.agents/skills/${dir}/SKILL.md`)
    expect(found[0]).toContain(SOURCES.skills)
  })
})
