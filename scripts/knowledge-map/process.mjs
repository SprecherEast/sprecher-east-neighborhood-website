/**
 * How we work, as nodes (#1462, #1705): the agent skills, subagents, role guides, decision records,
 * guidelines, process documents and rule files, each typed by where it lives and described by its
 * front matter or first paragraph. Each kind has an area for its folder, and a subfolder that holds
 * documents is an area nested in its parent. The areas hang off the site; the scan places each under
 * Governance or Delivery. The links between documents become relationships. Pure.
 */
import path from 'node:path'

import { parseFrontmatter, splitFrontmatter } from '../frontmatter.mjs'
import { makeEdge, makeNode, nodeId } from './graph.mjs'
import { groupOfFolder } from './groups.mjs'
import { linkedPaths } from './notes.mjs'

const SUMMARY_LIMIT = 240

/**
 * The areas of the kinds, in the order they are drawn: the type they hold, a name, and the folder that opens
 * the area. The group comes from `classify`, except where the model says otherwise (`group`): the scheduled
 * tasks page sits in `docs/` but is Delivery (decision 0026, 1.2).
 */
export const PROCESS_GROUPS = [
  { key: 'skills', type: 'skill', name: 'Agent skills', path: '.agents/skills' },
  { key: 'subagents', type: 'subagent', name: 'AI agents', path: '.claude/agents' },
  { key: 'roles', type: 'role', name: 'Role guides', path: 'docs/roles' },
  {
    key: 'decisions',
    type: 'decision',
    name: 'Decision records',
    path: 'docs/architecture/decisions',
  },
  { key: 'guidelines', type: 'guideline', name: 'Guidelines', path: 'docs/guidelines' },
  { key: 'process', type: 'process-doc', name: 'Process documents', path: 'docs/process' },
  { key: 'rules', type: 'rule', name: 'Agent rules', path: '.claude/rules' },
  { key: 'ci', type: 'ci-workflow', name: 'CI workflows', path: '.github/workflows' },
  {
    key: 'scheduled-tasks',
    type: 'scheduled-task',
    name: 'Scheduled tasks',
    path: 'docs/knowledge/scheduled-tasks.md',
    group: 'delivery',
  },
]

const PATTERNS = [
  ['skill', /^\.agents\/skills\/[^/]+\/SKILL\.md$/],
  ['subagent', /^\.claude\/agents\/.+\.md$/],
  ['role', /^docs\/roles\/(?!README\.md$).+\.md$/],
  ['decision', /^docs\/architecture\/decisions\/(?!README\.md$).+\.md$/],
  ['guideline', /^docs\/guidelines\/(?!README\.md$).+\.md$/],
  ['process-doc', /^docs\/process\/(?!README\.md$).+\.md$/],
  ['rule', /^\.claude\/rules\/.+\.md$/],
]

/** The kind of document a path is, or null when it is none of the kinds the map holds. */
export function classify(file) {
  return PATTERNS.find(([, pattern]) => pattern.test(file))?.[0] ?? null
}

const clean = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

const cut = (text) =>
  text.length <= SUMMARY_LIMIT ? text : `${text.slice(0, SUMMARY_LIMIT).replace(/\s+\S*$/, '')}…`

/** The first paragraph of prose: not a heading, a quote, a list, a table or a comment. */
function firstParagraph(body) {
  const lines = body.replace(/<!--[\s\S]*?-->/g, '').split('\n')
  const out = []
  for (const line of lines) {
    const text = line.trim()
    const prose = text && !/^(#|>|[-*] |\d+\. |\||```|---)/.test(text)
    if (prose) out.push(text)
    else if (out.length > 0) break
  }
  return cut(clean(out.join(' ')))
}

const titleOf = (body) => /^# (.+)$/m.exec(body)?.[1]?.trim() ?? ''

/** `{ date, status }` facts of a decision record, from its `- **Date:**` lines. */
function decisionFacts(body) {
  return ['Date', 'Status']
    .map((label) => [
      label,
      new RegExp(`^- \\*\\*${label}:\\*\\*\\s*(.+)$`, 'm').exec(body)?.[1]?.trim(),
    ])
    .filter(([, value]) => value)
    .map(([label, value]) => ({ label, value: clean(value) }))
}

const baseKey = (type, file) =>
  path.posix.basename(type === 'skill' ? path.posix.dirname(file) : file, '.md')

/**
 * A document's key: its file name, or its path under the kind's folder when another document of the kind has
 * the same file name, so two subfolders can each hold one and the ids stay what they were everywhere else.
 */
function keyOf(type, file, docs) {
  const key = baseKey(type, file)
  const same = docs.filter((doc) => classify(doc.path) === type && baseKey(type, doc.path) === key)
  if (same.length < 2) return key
  const root = PROCESS_GROUPS.find((group) => group.type === type).path
  return file.slice(root.length + 1).replace(/\.md$/, '')
}

function describe(type, key, file, text) {
  const { rest } = splitFrontmatter(text)
  const data = parseFrontmatter(text)
  const body = rest
  const title = titleOf(body)
  const description = typeof data.description === 'string' ? cut(clean(data.description)) : ''
  const base = { name: key, summary: description || firstParagraph(body), facts: [] }
  if (type === 'role') return { ...base, name: title || key }
  if (type === 'decision')
    return {
      ...base,
      name: title || key,
      summary:
        firstParagraph(
          body
            .split('\n## ')
            .slice(1)
            .join('\n## ')
            .replace(/^[^\n]*\n/, ''),
        ) || base.summary,
      facts: decisionFacts(body),
    }
  if (type === 'rule') {
    const paths = Array.isArray(data.paths) ? data.paths.join(', ') : ''
    return {
      ...base,
      name: title || key,
      facts: paths ? [{ label: 'Loads when work touches', value: paths }] : [],
    }
  }
  if (type === 'guideline' || type === 'process-doc') return { ...base, name: title || key }
  return base
}

const MIRROR = /Generated by [^\n]*? from (\S+?)\.\s/

const areaId = (key, folder, root) =>
  nodeId('group', folder === root ? key : `${key}/${folder.slice(root.length + 1)}`)

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * The folder whose area holds a document: its own folder, except a skill, which sits in a folder of its
 * own under the skills folder and is held by the skills area.
 */
const folderOf = (group, file) => (group.type === 'skill' ? group.path : path.posix.dirname(file))

/**
 * The areas of the kinds: one for each kind's own folder, and one for each subfolder that holds documents,
 * nested in the nearest area above it. `{ nodes, edges, areaOfFolder }`.
 */
function buildFolderAreas(docs, siteId) {
  const nodes = []
  const edges = []
  const areaOfFolder = new Map()
  for (const group of PROCESS_GROUPS) {
    const root = group.path
    const folders = new Set(
      docs
        .filter((doc) => classify(doc.path) === group.type)
        .map((doc) => folderOf(group, doc.path)),
    )
    const all = [...new Set([root, ...folders])].sort()
    const placed = []
    for (const folder of all) {
      const id = areaId(group.key, folder, root)
      const parent = [...placed].reverse().find((other) => folder.startsWith(`${other.folder}/`))
      const isRoot = folder === root
      const name = isRoot ? group.name : sentence(path.posix.basename(folder).replace(/-/g, ' '))
      nodes.push(
        makeNode({
          id,
          type: 'group',
          name,
          summary: isRoot ? '' : `The documents in ${folder}.`,
          path: folder,
          module: nodeId('group', group.key),
          group: isRoot ? (group.group ?? groupOfFolder(folder)) : '',
        }),
      )
      edges.push(makeEdge({ from: parent ? parent.id : siteId, to: id, type: 'contains' }))
      placed.push({ folder, id })
      areaOfFolder.set(`${group.type}\0${folder}`, id)
    }
  }
  return { nodes, edges, areaOfFolder }
}

/** `{ nodes, edges, gaps }`; `docs` are `{ path, text }` of every Markdown file, `files` all repository files. */
export function buildProcess({ docs, files, siteId }) {
  const { nodes, edges, areaOfFolder } = buildFolderAreas(docs, siteId)
  const groupFor = new Map(PROCESS_GROUPS.map((group) => [group.type, group]))

  for (const doc of docs) {
    const type = classify(doc.path)
    if (!type) continue
    const key = keyOf(type, doc.path, docs)
    const id = nodeId(type, key)
    const { name, summary, facts } = describe(type, key, doc.path, doc.text)
    const group = groupFor.get(type)
    const top = nodeId('group', group.key)
    nodes.push(makeNode({ id, type, name, summary, path: doc.path, module: top, facts }))
    const holder = areaOfFolder.get(`${type}\0${folderOf(group, doc.path)}`)
    edges.push(makeEdge({ from: holder, to: id, type: 'contains' }))
    for (const link of linkedPaths(doc.text, doc.path, files)) {
      if (link !== doc.path)
        edges.push(makeEdge({ from: id, to: `path:${link}`, type: 'mentions' }))
    }
    const mirror = type === 'rule' ? MIRROR.exec(doc.text)?.[1] : null
    if (mirror) edges.push(makeEdge({ from: id, to: `path:${mirror}`, type: 'mirrors' }))
  }
  return { nodes, edges, gaps: [] }
}
