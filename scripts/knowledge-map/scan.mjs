/**
 * The scan (#1462): every input of the repository, turned by the builders into parts, joined into
 * one checked graph. Pure: the files, a way to read them and the facts are given, so the same
 * inputs always give the same graph.
 */
import { parseKnowledgeMap } from '../agent-context-maps.mjs'
import { buildApi } from './api.mjs'
import { readPayload } from './payloads.mjs'
import { buildAreas, SITE_ID } from './areas.mjs'
import { buildComponents } from './components.mjs'
import { buildContentTypes } from './contentTypes.mjs'
import { readAdapterExports } from './adapterExports.mjs'
import { readDataLinks, unownedDataLinks } from './dataLinks.mjs'
import { buildFindings, lineRulesOf, withDataRules } from './findings.mjs'
import { assemble, nodeId } from './graph.mjs'
import { placeInGroups } from './groups.mjs'
import { buildImports } from './imports.mjs'
import { buildLayers, placeInLayers } from './layers.mjs'
import { buildJobs } from './jobs.mjs'
import { readNote } from './notes.mjs'
import { resolvePathTargets } from './paths.mjs'
import { buildProcess, classify } from './process.mjs'
import { buildScheduledTasks } from './scheduled.mjs'
import { buildScreens } from './screens.mjs'
import { buildTargets } from './target.mjs'
import { readSourceImports } from './sourceImports.mjs'
import { buildTools } from './tools.mjs'
import { vocabulary } from './vocabulary.mjs'
import { buildWorkflows } from './workflows.mjs'

const SCHEDULED_PAGE = 'docs/knowledge/scheduled-tasks.md'
const WORKFLOWS = /^\.github\/workflows\/[^/]+\.ya?ml$/

const groupId = (key) => nodeId('group', key)

/** Whether a repository path (a file, or a folder holding files) exists in the list. */
const existsIn = (files) => {
  const set = new Set(files)
  const folders = new Set(
    files.flatMap((file) =>
      file
        .split('/')
        .slice(0, -1)
        .map((_, i, parts) => parts.slice(0, i + 1).join('/')),
    ),
  )
  return (target) => set.has(target) || folders.has(target)
}

/**
 * `{ graph, errors }`. `inputs`: `schema`, `files` (every repository file), `ignored` (those of them git
 * ignores, which the scan reads but never counts as code), `read(file)`, `mapJson`,
 * `facts` ({ models, api, mcp, scheduled }), `components`, `componentUsers`, `routes`, `packageJson`,
 * `payloadUses` (`readPayloadUses`). The graph's `findings` are the to-remove layer (#1696), each
 * naming the ports that replace it, and its `targets` the to-build layer's ports (#1707).
 */
export function scanGraph(inputs) {
  const { schema, read, facts } = inputs
  const files = [...inputs.files].sort()
  const exists = existsIn(files)
  const mapEntries = parseKnowledgeMap(inputs.mapJson)
  const missingNotes = mapEntries
    .filter((entry) => !files.includes(entry.source))
    .map((entry) => ({
      kind: 'map-note-missing',
      node: SITE_ID,
      message: `docs/knowledge/map.json lists ${entry.source}, which does not exist`,
    }))
  const notes = mapEntries
    .filter((entry) => files.includes(entry.source))
    .map((entry) => readNote(entry.source, read(entry.source), { schema, files }))
  const areas = buildAreas({ files, notes, mapEntries })
  const { ownerOf } = areas
  const areaIds = areas.nodes
    .filter((n) => ['module', 'platform-area'].includes(n.type))
    .map((n) => n.id)
  const moduleIds = areas.nodes.filter((n) => n.type === 'module').map((n) => n.id)
  const dependencies = inputs.packageJson.dependencies ?? {}
  const database =
    Object.keys(dependencies).find((name) => name.startsWith('@payloadcms/db-')) ?? ''

  const contentTypes = buildContentTypes({ models: facts.models, ownerOf, database })
  const typeNodes = contentTypes.nodes.filter((n) => n.type === 'collection' || n.type === 'global')
  const typeIds = typeNodes.map((n) => n.id)
  const screens = buildScreens({
    routes: inputs.routes,
    adminPages: facts.api.adminPages,
    moduleIds,
    contentTypeIds: typeIds,
    siteId: SITE_ID,
  })
  // what each endpoint takes and answers, read from its source; a file that is not there reads as nothing
  const known = new Set(files)
  const readKnown = (file) => (known.has(file) ? read(file) : '')
  const api = buildApi({
    api: facts.api,
    contentTypes: typeNodes,
    ownerOf,
    siteId: SITE_ID,
    payloadOf: (file, name) => readPayload(file, name, readKnown),
  })
  const holderId = ownerOf(facts.mcp.auth.file)?.top ?? SITE_ID
  const tools = buildTools({
    mcp: facts.mcp,
    contentTypeIds: typeIds,
    holderId,
    endpointId: nodeId('endpoint', `mcp:${facts.api.mcp.path}`),
  })
  const jobs = buildJobs({
    scheduled: facts.scheduled,
    contentTypeIds: typeIds,
    ownerOf,
    payloadId: nodeId('platform-area', 'payload'),
  })
  const components = buildComponents({
    components: inputs.components,
    users: inputs.componentUsers,
    ownerOf,
    screenByFile: screens.screenByFile,
  })
  const layers = buildLayers({ files, ownerOf })
  const sources = readSourceImports({ files, read, ignored: inputs.ignored })
  const dataLinks = readDataLinks({ files, read })
  const findings = buildFindings({
    sources,
    payloadUses: inputs.payloadUses,
    contentTypes,
    adapterExports: readAdapterExports({ files, read }),
    dataLinks,
  })
  const target = buildTargets({
    findings,
    sources,
    read,
    exists,
    ownerOf,
    layerIdOf: layers.layerIdOf,
  })
  const imports = buildImports({
    sources,
    rulesOf: lineRulesOf(findings),
    dependencies,
    ownerOf,
    areaIds,
    siteId: SITE_ID,
    layerIdOf: layers.layerIdOf,
  })
  const docs = files
    .filter((f) => f.endsWith('.md') && classify(f))
    .map((path) => ({ path, text: read(path) }))
  const process = buildProcess({ docs, files, siteId: SITE_ID })
  const workflows = buildWorkflows({
    workflows: files.filter((f) => WORKFLOWS.test(f)).map((path) => ({ path, text: read(path) })),
    groupId: groupId('ci'),
  })
  const scheduled = buildScheduledTasks({
    page: { path: SCHEDULED_PAGE, text: read(SCHEDULED_PAGE) },
    extras: facts.scheduled.extras,
    groupId: groupId('scheduled-tasks'),
  })

  const parts = placeInGroups(
    placeInLayers(
      resolvePathTargets(
        withDataRules(
          [
            { nodes: [], edges: [], gaps: missingNotes },
            areas,
            contentTypes,
            screens,
            api,
            tools,
            jobs,
            components,
            layers,
            imports,
            process,
            workflows,
            scheduled,
            target,
          ],
          findings,
        ),
      ),
      layers.layerIdOf,
    ),
    SITE_ID,
  )
  const { graph, errors } = assemble(parts, { exists, vocab: vocabulary(schema) })
  return {
    graph: { ...graph, findings: target.findings, targets: target.targets },
    errors: [...errors, ...target.errors, ...unownedDataLinks(contentTypes, dataLinks)],
  }
}
