/**
 * The to-remove layer (#1696, decision 0026 3.3 steps 3 and 4): every connection that violates a new
 * dependency rule, with the rule, its mark, the file, the target and the rule's replacement. The
 * rules and how each sees a connection are the architecture model's (`rulesBroken`); this file only
 * turns what the scan read into the model's facts, and marks the lines of the graph they stand for.
 * Pure.
 */
import {
  BUILD_GUARDS,
  CONTENT_BASE,
  FACT,
  byRuleOrder,
  fileFact,
  importFact,
  markOf,
  rulesBroken,
} from '../architecture/model.mjs'
import { compare, nodeId } from './graph.mjs'

const AREA_PREFIX = nodeId('module', '')

const byRuleThenLocation = (a, b) =>
  byRuleOrder(a.rule, b.rule) ||
  compare(a.file, b.file) ||
  compare(a.target, b.target) ||
  compare(a.detail, b.detail)

/**
 * One finding per rule the fact violates. `location` names the one spot in the code (an import, a
 * call, a field) that may violate several rules; `under` is `{ group, area }` it is counted under.
 * `quickFix` marks a violation a one-line change removes: the build guard in business code, which
 * the lint limit on client code makes safe to drop (owner, 2026-12-06, #1766).
 */
const findingsOf = (fact, { file, target, detail, location, under }) =>
  rulesBroken(fact).map((rule) => ({
    rule: rule.id,
    mark: markOf(rule),
    file,
    target,
    detail,
    location,
    quickFix: BUILD_GUARDS.includes(target),
    group: under.group,
    area: under.area,
    replacement: rule.replacement,
  }))

function importFindings(sources) {
  return sources.flatMap(({ file, imports }) =>
    imports.flatMap((imported) => {
      const fact = importFact(file, imported)
      if (!fact) return []
      const target = imported.resolved ?? imported.specifier
      return findingsOf(fact, {
        file,
        target,
        detail: imported.typeOnly ? 'type-only import' : 'import',
        location: `${file} imports ${target}`,
        under: fact.from,
      })
    }),
  )
}

/** An adapter file's export that isn't its typed adapter (`readAdapterExports`, rule L12). */
function adapterFindings(adapterExports) {
  return adapterExports.flatMap(({ file, line, name }) => {
    const fact = fileFact(FACT.adapterExport, file)
    return findingsOf(fact, {
      file,
      target: `export ${name}`,
      detail: `line ${line}`,
      location: `${file}:${line}`,
      under: fact.from,
    })
  })
}

/**
 * The owner of each content type (by node id): the shared content base for its types, else the area
 * folder that holds it in the scan's data model, else null (no area owns it: media, Payload's own).
 */
/** Content type node id → its owner: an area's folder name, the content base's key, or null. */
export function ownersOf(contentTypes) {
  const owners = new Map()
  for (const node of contentTypes.nodes) {
    if (node.type !== 'collection' && node.type !== 'global') continue
    const area = node.module.startsWith(AREA_PREFIX) ? node.module.slice(AREA_PREFIX.length) : null
    owners.set(node.id, CONTENT_BASE.types.includes(node.name) ? CONTENT_BASE.key : area)
  }
  return owners
}

function useFindings(payloadUses, contentTypes) {
  const owners = ownersOf(contentTypes)
  const idOf = new Map([...owners.keys()].map((id) => [id.slice(id.indexOf(':') + 1), id]))
  const collections = [...owners.keys()].filter((id) => id.startsWith('collection:'))
  return payloadUses.flatMap((use) => {
    const line = `line ${use.line}`
    const location = `${use.file}:${use.line}`
    if (use.kind === FACT.payloadQuery) {
      const fact = fileFact(FACT.payloadQuery, use.file)
      return findingsOf(fact, {
        file: use.file,
        target: 'Local API arguments',
        detail: line,
        location,
        under: fact.from,
      })
    }
    const fact = fileFact(FACT.payloadCall, use.file, { operation: use.operation })
    const found = findingsOf(fact, {
      file: use.file,
      target: use.operation,
      detail: line,
      location,
      under: fact.from,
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
          location,
          under: access.from,
        }),
      )
    }
    return found
  })
}

// The data model names a field with its cardinality: `categories (many)`
const fieldPath = (via) => via.replace(/ \([^)]*\)$/, '')

/**
 * Whether the owner of the field's target declares the link in its contract (`readDataLinks`):
 * the same content type, field and target, and only for a target that owner owns.
 */
const declaredBy = (dataLinks, { from, to, field, toOwner }) =>
  dataLinks.some(
    (link) =>
      link.owner === toOwner && link.from === from && link.to === to && link.field === field,
  )

function referenceFindings(contentTypes, dataLinks) {
  const owners = ownersOf(contentTypes)
  const nodes = new Map(contentTypes.nodes.map((node) => [node.id, node]))
  return contentTypes.edges
    .filter((edge) => edge.type === 'references')
    .flatMap((edge) => {
      const fromOwner = owners.get(edge.from)
      const toOwner = owners.get(edge.to)
      const under = { group: 'business', area: fromOwner }
      const { name, path } = nodes.get(edge.from)
      const to = nodes.get(edge.to)?.name
      // two content types can share a file (header and footer), so a field is named with its type
      return edge.via.flatMap((field) => {
        const declared = declaredBy(dataLinks, { from: name, to, field: fieldPath(field), toOwner })
        const fact = { kind: FACT.reference, fromOwner, toOwner, declared }
        return findingsOf(fact, {
          file: path,
          target: edge.to,
          detail: `${name}: ${field}`,
          location: `${edge.from} ${field}`,
          under,
        })
      })
    })
}

/**
 * Every to-remove finding, in the record's order of rules, then by file, target and detail.
 * `sources` from `readSourceImports`, `payloadUses` from `readPayloadUses`, `contentTypes` the part
 * `buildContentTypes` returns, `adapterExports` from `readAdapterExports`, `dataLinks` from
 * `readDataLinks`.
 */
export function buildFindings({
  sources,
  payloadUses,
  contentTypes,
  adapterExports = [],
  dataLinks = [],
}) {
  const all = [
    ...importFindings(sources),
    ...adapterFindings(adapterExports),
    ...useFindings(payloadUses, contentTypes),
    ...referenceFindings(contentTypes, dataLinks),
  ]
  const unique = new Map(all.map((f) => [[f.rule, f.file, f.target, f.detail].join('\0'), f]))
  return [...unique.values()].sort(byRuleThenLocation)
}

/** `(file, import) => rule ids`: the rules one import of a file violates, for the `uses` lines it adds to. */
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
