/**
 * The to-remove layer (#1696, decision 0026 3.3 steps 3 and 4): every connection that breaks a new
 * dependency rule, with the rule, its mark, the file, the target and the rule's replacement. The
 * rules and how each sees a connection are the architecture model's (`rulesBroken`); this file only
 * turns what the scan read into the model's facts, and marks the lines of the graph they stand for.
 * Pure.
 */
import {
  FACT,
  byRuleOrder,
  fileFact,
  importFact,
  markOf,
  rulesBroken,
} from '../architecture/model.mjs'
import { compare, nodeId } from './graph.mjs'

const AREA_PREFIX = nodeId('module', '')

const byRuleThenPlace = (a, b) =>
  byRuleOrder(a.rule, b.rule) ||
  compare(a.file, b.file) ||
  compare(a.target, b.target) ||
  compare(a.detail, b.detail)

/** One finding per rule the fact breaks. `place` is `{ group, area }` of what the finding is counted under. */
const findingsOf = (fact, { file, target, detail, place }) =>
  rulesBroken(fact).map((rule) => ({
    rule: rule.id,
    mark: markOf(rule),
    file,
    target,
    detail,
    group: place.group,
    area: place.area,
    replacement: rule.replacement,
  }))

function importFindings(sources) {
  return sources.flatMap(({ file, imports }) =>
    imports.flatMap((imported) => {
      const fact = importFact(file, imported)
      if (!fact) return []
      return findingsOf(fact, {
        file,
        target: imported.resolved ?? imported.specifier,
        detail: imported.typeOnly ? 'type-only import' : 'import',
        place: fact.from,
      })
    }),
  )
}

/** The area folder that owns each content type (by node id), from the scan's data model; null for Payload's own. */
function ownersOf(contentTypes) {
  const owners = new Map()
  for (const node of contentTypes.nodes) {
    if (node.type !== 'collection' && node.type !== 'global') continue
    owners.set(
      node.id,
      node.module.startsWith(AREA_PREFIX) ? node.module.slice(AREA_PREFIX.length) : null,
    )
  }
  return owners
}

function useFindings(payloadUses, contentTypes) {
  const owners = ownersOf(contentTypes)
  const idOf = new Map([...owners.keys()].map((id) => [id.slice(id.indexOf(':') + 1), id]))
  const collections = [...owners.keys()].filter((id) => id.startsWith('collection:'))
  return payloadUses.flatMap((use) => {
    const line = `line ${use.line}`
    if (use.kind === FACT.payloadQuery) {
      const fact = fileFact(FACT.payloadQuery, use.file)
      return findingsOf(fact, {
        file: use.file,
        target: 'Local API arguments',
        detail: line,
        place: fact.from,
      })
    }
    const fact = fileFact(FACT.payloadCall, use.file, { operation: use.operation })
    const found = findingsOf(fact, {
      file: use.file,
      target: use.operation,
      detail: line,
      place: fact.from,
    })
    // a call that could name any collection (a generic helper) names none in particular
    const named = use.slugs.map((slug) => idOf.get(slug)).filter(Boolean)
    const wide = collections.length > 1 && collections.every((id) => named.includes(id))
    for (const id of wide ? [] : named) {
      const access = fileFact(FACT.contentAccess, use.file, { owner: owners.get(id) })
      found.push(
        ...findingsOf(access, {
          file: use.file,
          target: id,
          detail: `${use.operation}, ${line}`,
          place: access.from,
        }),
      )
    }
    return found
  })
}

function referenceFindings(contentTypes) {
  const owners = ownersOf(contentTypes)
  const pathOf = new Map(contentTypes.nodes.map((node) => [node.id, node.path]))
  return contentTypes.edges
    .filter((edge) => edge.type === 'references')
    .flatMap((edge) => {
      const fact = {
        kind: FACT.reference,
        fromOwner: owners.get(edge.from),
        toOwner: owners.get(edge.to),
      }
      const place = { group: 'business', area: fact.fromOwner }
      return edge.via.flatMap((field) =>
        findingsOf(fact, { file: pathOf.get(edge.from), target: edge.to, detail: field, place }),
      )
    })
}

/**
 * Every to-remove finding, in the record's order of rules, then by file, target and detail.
 * `sources` from `readSourceImports`, `payloadUses` from `readPayloadUses`, `contentTypes` the part
 * `buildContentTypes` returns.
 */
export function buildFindings({ sources, payloadUses, contentTypes }) {
  const all = [
    ...importFindings(sources),
    ...useFindings(payloadUses, contentTypes),
    ...referenceFindings(contentTypes),
  ]
  const unique = new Map(all.map((f) => [[f.rule, f.file, f.target, f.detail].join('\0'), f]))
  return [...unique.values()].sort(byRuleThenPlace)
}

/** `(file, import) => rule ids`: the rules one import of a file breaks, for the `uses` lines it adds to. */
export function lineRulesOf(findings) {
  const rules = new Map()
  for (const f of findings) {
    const key = `${f.file}\0${f.target}`
    rules.set(key, [...(rules.get(key) ?? []), f.rule])
  }
  return (file, imported) => [
    ...new Set(rules.get(`${file}\0${imported.resolved ?? imported.specifier}`) ?? []),
  ]
}

// The data rules and the lines they mark: a relation field on its `references` line, a Payload
// operation on another area's content type on the `reads` or `writes` line of the part in that file
const DATA_LINES = { D2: ['references'], D3: ['reads', 'writes'] }

/** The parts, with `rules` and `files` on each data line a D2 or D3 finding stands for. */
export function withDataRules(parts, findings) {
  const pathOf = new Map(parts.flatMap((part) => part.nodes).map((node) => [node.id, node.path]))
  const marks = new Map()
  for (const f of findings) {
    for (const type of DATA_LINES[f.rule] ?? []) {
      const key = `${type}\0${f.file}\0${f.target}`
      marks.set(key, { rule: f.rule, file: f.file })
    }
  }
  return parts.map((part) => ({
    ...part,
    edges: part.edges.map((edge) => {
      const mark = marks.get(`${edge.type}\0${pathOf.get(edge.from)}\0${edge.to}`)
      return mark ? { ...edge, rules: [mark.rule], files: [mark.file] } : edge
    }),
  }))
}
