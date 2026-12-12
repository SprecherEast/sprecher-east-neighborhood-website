import type { Clusters } from './clusters'
import { isListed, listedBy, plural } from './disclosure'
import { kindOf, typeTag } from './kinds'
import { NOUNS, shortName } from './openArea'
import { usersOf } from './foundation'
import type { MapModel } from './model'

/**
 * What a node holds (the owner's decision of 2026-12-06 on #1753), listed in its details instead of
 * drawn, grouped and tidy: a note's sections (its headings, and its rules by the layer each sits in), a category's
 * libraries, a folded group's parts, the parts folded inside a layer or a folder. Each row names the file that
 * opens, so the GitHub and VS Code links say where they go.
 */

/** One row: the part it picks (-1 for a heading), its name, the file it opens and a word on the right. */
export type ContentItem = {
  part: number
  name: string
  kind: string
  file: string
  side: string
  /** A row for a node that is no part of the graph (the foundation): its id on the map, which a click picks */
  node?: string
}

/** One group of rows, with the file every row shares (then the group links it once and the rows link nothing). */
export type ContentGroup = { key: string; title: string; items: ContentItem[]; file?: string }

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** The anchor GitHub gives a Markdown heading: lower case, punctuation dropped, spaces as hyphens. */
export const headingAnchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-')

/** The types that are an area's structure, listed first, in reverse order of importance (`indexOf` ranks them). */
const STRUCTURE = ['note', 'feature', 'group', 'layer']

const RULES_HEADING = 'Rules and the tests that protect them'

export const itemOf = (model: MapModel, part: number, side = ''): ContentItem => ({
  part,
  name: model.nodes[part].name,
  kind: kindOf(model.nodes[part].type).key,
  file: model.nodes[part].path,
  side,
})

/** The groups whose rows all open one file name it once, on the group. */
function shareFiles(groups: ContentGroup[]): ContentGroup[] {
  return groups
    .filter((g) => g.items.length > 0)
    .map((g) => {
      const files = new Set(g.items.map((i) => i.file))
      return files.size === 1 && g.items.length > 1 ? { ...g, file: [...files][0] } : g
    })
}

/**
 * Libraries as one group of rows, by name, each with its version and `use` (how many use it); they all open
 * `package.json`, so the group links it once.
 */
export function libraryGroup(
  model: MapModel,
  key: string,
  libraries: readonly number[],
  use: (library: number) => string,
): ContentGroup {
  const version = (p: number) => model.nodes[p].facts.find((f) => f.label === 'Version')?.value
  const [group] = shareFiles([
    {
      key,
      title: 'Libraries',
      items: libraries
        .map((p) => itemOf(model, p, [version(p), use(p)].filter(Boolean).join(' · ')))
        .sort((a, b) => a.name.localeCompare(b.name)),
    },
  ])
  return group
}

/** A library category: a group whose parts are libraries. */
export const isCategory = (model: MapModel, part: number) =>
  model.nodes[part].type === 'group' &&
  model.children[part].length > 0 &&
  model.children[part].every((c) => model.nodes[c].type === 'library')

/** Parts grouped by their type ("Screens", "Layers"), the largest group first. */
export function byType(
  model: MapModel,
  parts: readonly number[],
  prefix = '',
  /** The open area's name, left off its parts' names ("Application layer", not "Accounts: Application layer") */
  area = '',
): ContentGroup[] {
  const groups = new Map<string, number[]>()
  for (const p of parts)
    groups.set(model.nodes[p].type, [...(groups.get(model.nodes[p].type) ?? []), p])
  return shareFiles(
    [...groups]
      // the structure first (layers, then folders), then the largest group
      .sort(
        (a, b) =>
          STRUCTURE.indexOf(b[0]) - STRUCTURE.indexOf(a[0]) ||
          b[1].length - a[1].length ||
          a[0].localeCompare(b[0]),
      )
      .map(([type, members]) => ({
        key: `${prefix}${type}`,
        title:
          type === 'group' && members.every((m) => isCategory(model, m))
            ? 'Library categories'
            : capital(NOUNS[type] ?? plural(typeTag(type))),
        items: members
          .map((p) => ({ ...itemOf(model, p), name: shortName(model.nodes[p].name, area) }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      })),
  )
}

/** A note's sections: its headings (each opening at its anchor), then its rules, grouped by the layer each sits in. */
function sectionsOf(model: MapModel, note: number, rules: readonly number[]): ContentGroup[] {
  const node = model.nodes[note]
  const headings = (node.facts.find((f) => f.label === 'Sections')?.value ?? '')
    .split(', ')
    .filter(Boolean)
  const byLayer = new Map<number, number[]>()
  for (const r of rules) byLayer.set(model.parent[r], [...(byLayer.get(model.parent[r]) ?? []), r])
  const layerName = (at: number) => {
    const n = model.nodes[at]
    // a layer is named "<area>: <layer>"; the area is the note's own, so only the layer is said
    return n?.type === 'layer' ? n.name.split(': ').slice(1).join(': ') || n.name : 'The whole area'
  }
  const ruleGroups = [...byLayer]
    .sort(
      ([a], [b]) =>
        (model.nodes[a]?.type === 'layer' ? 1 : 0) - (model.nodes[b]?.type === 'layer' ? 1 : 0) ||
        a - b,
    )
    .map(([at, members]) => ({
      key: `rules:${at}`,
      title: `Rules · ${layerName(at)}`,
      // a rule opens the test that protects it, the file the scanner gives it
      items: members.map((p) =>
        itemOf(
          model,
          p,
          model.nodes[p].links.length > 1 ? `${model.nodes[p].links.length} tests` : 'test',
        ),
      ),
    }))
  return [
    {
      key: 'sections',
      title: 'Sections',
      items: headings.map((h) => ({
        part: -1,
        name: h,
        kind: 'doc',
        file: `${node.path}#${headingAnchor(h)}`,
        side: h === RULES_HEADING ? `${rules.length} rules` : '',
      })),
      file: undefined,
    },
    ...shareFiles(ruleGroups),
  ].filter((g) => g.items.length > 0)
}

/**
 * What a part holds, for its details: a note's sections, a category's libraries, or the parts inside it (in its
 * area, at any depth, the listed ones left to their own lister). Empty for a part that holds nothing.
 */
export function contentsOf(model: MapModel, clusters: Clusters, part: number): ContentGroup[] {
  const listed = listedBy(model).get(part) ?? []
  const node = model.nodes[part]
  if (node.type === 'note') return sectionsOf(model, part, listed)
  if (listed.length > 0)
    return [libraryGroup(model, 'listed', listed, (p) => `used by ${usersOf(model, p).length}`)]
  const key = clusters.clusterOf[part]
  const inside: number[] = []
  const stack = [...model.children[part]]
  for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
    if (clusters.clusterOf[at] !== key || isListed(model, at)) continue
    inside.push(at)
    stack.push(...model.children[at])
  }
  return byType(model, inside, 'inside:')
}
