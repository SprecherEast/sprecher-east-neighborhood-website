import { OTHER_CLUSTER, type Clusters } from './clusters'
import { isCategory } from './contents'
import type { Hierarchy } from './domains'
import { kindOf, typeTag } from './kinds'
import { fieldTarget } from './links'
import type { MapModel } from './model'
import { revealKind } from './reveal'
import { fieldKind } from './fieldKinds'
import type { MapField } from './types'

/** One row of a list in the details: another part, its kind for the dot, and its area on the right. */
export type Item = { part: number; name: string; kind: string; side: string; count?: number }

/** A row of "At a glance": a label, its value, shown as code when `mono`, as a chip that opens `part` when given. */
export type Glance = { label: string; value: string; mono?: boolean; part?: number }

/** A stat tile; `section` is the section a click jumps to, `warn` tints it as a warning. */
export type Stat = { label: string; value: number; section?: string; warn?: boolean }

export type ListSection = { key: string; title: string; items: Item[] }

/** A field or a column, with the parts that point at it through it. */
export type FieldRow = MapField & { kind: string; target: number }

/** Everything the details panel shows for a part; an empty part of it is a section that is not shown. */
export type PartDetails = {
  chips: string[]
  title: string
  summary: string
  glance: Glance[]
  /** The facts too long for a glance */
  more: Glance[]
  stats: Stat[]
  lists: ListSection[]
  aliases: string[]
  tables: Item[]
  endpoints: Item[]
  /** The HTTP verbs of an endpoint */
  verbs: string[]
  /** What an endpoint takes and answers, by where in the exchange */
  payload: { where: string; fields: FieldRow[] }[]
  answers: string
  fields: FieldRow[]
  /** For a table: the parts that point at it, through which of their fields */
  referencedBy: Item[]
  watchOuts: string[]
  issues: number[]
}

const DOCS = new Set(['docs', 'rules', 'skills', 'agents'])
const DATA = new Set(['data', 'api', 'jobs', 'mcp'])
const PAYLOAD_PARTS = ['request', 'query', 'form', 'response']
/** A fact longer than this many characters is a detail, shown under "More facts" rather than at a glance */
const SHORT_FACT = 48
/** The scanner's facts that are a path, shown in code type like the part's own file or folder. */
const PATH_FACTS = new Set(['Folder'])

const SKIP_FACTS = new Set(['Issues', 'Methods', 'Answers'])

/**
 * A part's chips: its kind, then its group, unless the group only repeats the kind (a business area in Business
 * areas), so the two never read as one word twice.
 */
export function chipsOf(kind: string, group: string): string[] {
  const same = (a: string) => a.toLowerCase().replace(/s$/, '')
  return [kind, group].filter((c, i) => c !== '' && (i === 0 || same(c) !== same(kind)))
}

/** Whether a path names a folder (a layer's, a folder area's): its last segment has no extension. */
export const isFolder = (path: string) => !/[^/]\.[^/.]+$/.test(path)

/** The area a part belongs to, by name: none for the site and the group nodes. */
export function placeOf(clusters: Clusters, part: number): string {
  const key = clusters.clusterOf[part]
  // the site and the group nodes are the map's root and domains, in no area
  return key === OTHER_CLUSTER ? '' : (clusters.byKey.get(key)?.label ?? '')
}

const itemOf = (model: MapModel, clusters: Clusters, part: number, count?: number): Item => ({
  part,
  name: model.nodes[part].name,
  kind: kindOf(model.nodes[part].type).key,
  side: placeOf(clusters, part),
  count,
})

const byName = (a: Item, b: Item) => a.name.localeCompare(b.name)

/** A summary as a sentence: the notes write theirs from a lower-case word, to follow a name. */
export const sentence = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '')

/** The issue numbers a node's facts cite. */
export function issuesOf(facts: readonly { label: string; value: string }[]): number[] {
  const fact = facts.find((f) => f.label === 'Issues')
  return fact ? [...fact.value.matchAll(/#(\d+)/g)].map(([, n]) => Number(n)) : []
}

const rows = (model: MapModel, fields: readonly MapField[]): FieldRow[] =>
  fields.map((f) => ({ ...f, kind: fieldKind(f.type), target: fieldTarget(model, f.detail) }))

/** The details of one part, by its kind: a screen or other part, an endpoint, or a table. */
export function partDetails(
  model: MapModel,
  clusters: Clusters,
  tree: Hierarchy,
  part: number,
): PartDetails {
  const node = model.nodes[part]
  const item = (p: number, count?: number) => itemOf(model, clusters, p, count)
  const uses = new Map<number, number>()
  const usedBy = new Map<number, number>()
  const mentions = new Map<number, number>()
  const mentionedIn = new Map<number, number>()
  const tables = new Set<number>()
  const endpoints = new Set<number>()
  const referencedBy: Item[] = []
  const bump = (map: Map<number, number>, p: number) => map.set(p, (map.get(p) ?? 0) + 1)
  for (const i of model.incident[part]) {
    const edge = model.edges[i]
    if (edge.type === 'contains') continue
    const out = edge.from === part
    const other = out ? edge.to : edge.from
    const kind = revealKind(model.nodes[other].type)
    if (kind === 'tables') tables.add(other)
    if (kind === 'endpoints') endpoints.add(other)
    if (!out && edge.type === 'references')
      referencedBy.push({ ...item(other), side: edge.via.join(', ') || item(other).side })
    if (kind) continue
    if (DOCS.has(edge.layer)) bump(out ? mentions : mentionedIn, other)
    else if (!DATA.has(edge.layer)) bump(out ? uses : usedBy, other)
  }
  // parts that touch the same tables, the most shared first
  const shares = new Map<number, number>()
  for (const table of tables)
    for (const i of model.incident[table]) {
      const edge = model.edges[i]
      const other = edge.from === table ? edge.to : edge.from
      if (other !== part && !revealKind(model.nodes[other].type) && DATA.has(edge.layer))
        bump(shares, other)
    }
  const list = (key: string, title: string, map: Map<number, number>) => ({
    key,
    title,
    items: [...map]
      .map(([p, n]) => item(p, n))
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || byName(a, b)),
  })
  const cluster = clusters.clusterOf[part]
  const fact = (label: string) => node.facts.find((f) => f.label === label)?.value ?? ''
  const own = rows(model, node.fields)
  const isEndpoint = node.type === 'endpoint'
  // a REST endpoint takes and answers the documents of the table it exposes; the others what their source reads
  const exposed = isEndpoint && own.length === 0 ? [...tables][0] : undefined
  const payload = !isEndpoint
    ? []
    : exposed !== undefined
      ? [{ where: 'document', fields: rows(model, model.nodes[exposed].fields) }]
      : PAYLOAD_PARTS.map((where) => ({
          where,
          fields: own.filter((f) => f.notes[0] === where),
        })).filter((p) => p.fields.length > 0)
  const glance: Glance[] = [
    ...(fact('Address') ? [{ label: 'Route', value: fact('Address'), mono: true }] : []),
    { label: 'ID', value: node.id, mono: true },
    ...(clusters.byKey.has(cluster) && cluster !== OTHER_CLUSTER
      ? [
          {
            label: 'Area',
            value: clusters.byKey.get(cluster)?.label ?? '',
            part: tree.areaPart.get(cluster),
          },
        ]
      : []),
    { label: isFolder(node.path) ? 'Folder' : 'File', value: node.path, mono: true },
    ...node.facts
      .filter(
        (f) =>
          !SKIP_FACTS.has(f.label) &&
          f.label !== 'Address' &&
          f.value &&
          f.value.length <= SHORT_FACT,
      )
      .map((f) => ({
        label: f.label,
        value: f.value,
        ...(PATH_FACTS.has(f.label) ? { mono: true } : {}),
      })),
  ]
  // the long facts (access rules, hooks) wait behind a summary at the end
  const more = node.facts
    .filter((f) => !SKIP_FACTS.has(f.label) && f.value.length > SHORT_FACT)
    .map((f) => ({ label: f.label, value: f.value }))
  const fields = isEndpoint ? [] : own
  const stats: Stat[] = [
    { label: 'fields', value: fields.length, section: 'fields' },
    { label: 'tables', value: tables.size, section: 'tables' },
    { label: 'endpoints', value: endpoints.size, section: 'endpoints' },
    { label: 'watch-outs', value: node.watchOuts.length, section: 'watch-outs', warn: true },
  ].filter((s) => s.value > 0)
  return {
    chips: chipsOf(
      // MOCKUP (#1708): a group of libraries is a library category, not a folder
      isCategory(model, part) ? 'library category' : typeTag(node.type),
      tree.domains.find((d) => d.key === tree.domainOf.get(cluster))?.label ?? '',
    ),
    title: node.name,
    summary: sentence(node.summary),
    glance,
    more,
    stats,
    lists: [
      list('uses', 'Uses', uses),
      list('used-by', 'Used by', usedBy),
      list('shares', 'Shares data with', shares),
      list('mentions', 'Mentions', mentions),
      list('mentioned-in', 'Mentioned in', mentionedIn),
    ].filter((l) => l.items.length > 0),
    aliases: node.aliases,
    tables: [...tables].map((p) => item(p)).sort(byName),
    endpoints: [...endpoints].map((p) => item(p)).sort(byName),
    verbs: fact('Methods')
      ? fact('Methods')
          .split(',')
          .map((v) => v.trim())
      : [],
    payload,
    answers: fact('Answers'),
    fields,
    referencedBy: referencedBy.sort(byName),
    watchOuts: node.watchOuts,
    issues: issuesOf(node.facts),
  }
}
