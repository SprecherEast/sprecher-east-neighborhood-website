/**
 * The pull request labeler may add area labels and markers from changed paths, never a type label.
 * A pull request carries exactly one type label (`.github/label-policy.json`), set by the author
 * from the issue; a path rule that adds a second one is re-added on every push.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

import { AREAS } from './architecture/model.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')

const policy = JSON.parse(read('.github/label-policy.json'))
const rules = yaml.load(read('.github/labeler.yml'))

describe('labeler path rules', () => {
  it('loads at least one rule', () => {
    expect(Object.keys(rules).length).toBeGreaterThan(0)
  })

  it('never add a type label', () => {
    const typeLabels = Object.keys(rules).filter((label) => policy.types.includes(label))
    expect(typeLabels).toEqual([])
  })

  it('only add labels the policy knows as an area or a marker', () => {
    const known = [...policy.areas, ...Object.keys(policy.markers)]
    expect(Object.keys(rules).filter((label) => !known.includes(label))).toEqual([])
  })
})

// One label per business area of the architecture model (decision record 0026, 1.3), named as the
// model names it, so the board can be read by area. The model is the source: a new area fails here
// until it has its label and labeler rule.
describe('business-area labels', () => {
  const globsOf = (label) =>
    (rules[label] ?? []).flatMap((rule) =>
      (rule['changed-files'] ?? []).flatMap((match) => match['any-glob-to-any-file'] ?? []),
    )

  it.each(AREAS.map((area) => [area.name.toLowerCase(), area.folder]))(
    '%s is an allowed area set from src/modules/%s',
    (label, folder) => {
      expect(policy.areas).toContain(label)
      expect(globsOf(label)).toContain(`src/modules/${folder}/**`)
    },
  )
})

describe('issue forms', () => {
  const forms = fs
    .readdirSync(path.join(root, '.github/ISSUE_TEMPLATE'))
    .filter((file) => /^\d-.*\.yml$/.test(file))

  it.each(forms)('%s offers exactly the allowed areas', (file) => {
    const form = yaml.load(read(`.github/ISSUE_TEMPLATE/${file}`))
    const area = form.body.find((field) => field.id === 'area')
    expect(area.attributes.options).toEqual(policy.areas)
  })
})
