/**
 * Measuring the JavaScript budget (#926): each public page's first-load client JavaScript, from
 * Next.js's own bundle analyzer. The production build runs with `--analyze`, and
 * `next analyze export` streams its graph as JSON Lines. A page's first load is every client `.js`
 * file in its non-lazy chunk groups (the runtime and what its layouts and page render); a part
 * behind `next/dynamic` sits in an `async` group and is not counted. Sizes are the analyzer's
 * compressed sizes (gzip, per module). The pages are the routes reference's
 * (`scripts/reference/routes.mjs`).
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

const CLIENT_JS = /^\[client-fs\]\/.*\.js$/
const SCHEMA_VERSION = 1
const ANALYZE_FIRST = 'build with `npm run build -- --analyze` first'

/** The pages of the routes reference, as the analyzer names them: a `@slot` folder adds no segment. */
export function pageRoutes(rows) {
  return new Set(
    rows.filter((row) => row.kind === 'page').map((row) => row.url.replace(/\/@[^/]+/g, '') || '/'),
  )
}

/** One part's bytes per file of a route, each module once: the export repeats some part records. */
function addPart(parts, record) {
  const files = parts.get(record.route) ?? new Map()
  const modules = files.get(record.filename) ?? new Map()
  modules.set(record.source_path, record.compressed_size)
  files.set(record.filename, modules)
  parts.set(record.route, files)
}

function checkMeta(record, snapshot) {
  if (record.schema_version !== SCHEMA_VERSION) {
    throw new Error(
      `the analyzer export is schema ${record.schema_version}; this reads schema ${SCHEMA_VERSION}`,
    )
  }
  if (snapshot && record.snapshot_name !== snapshot) {
    throw new Error(
      `the analyzer exported snapshot ${record.snapshot_name}, not the newest, ${snapshot}`,
    )
  }
}

/**
 * Compressed bytes of first-load client JavaScript for each of `routes`, from the analyzer's records
 * (an iterable or async iterable). A module counts once per output file, however often the export
 * repeats its record. Fails rather than guess: no `meta` record or another schema, a route missing
 * or without chunk groups, or no routes at all. `snapshot`, when given, is the snapshot the export
 * must have read.
 */
export async function firstLoadByRoute(records, routes, snapshot) {
  if (routes.size === 0) throw new Error('there are no pages to measure')
  const parts = new Map() // route -> file -> source path -> compressed bytes
  const firstLoad = new Map() // route -> files its non-lazy groups load
  const seen = new Set()
  let meta = false
  for await (const record of records) {
    if (record.type === 'meta') {
      checkMeta(record, snapshot)
      meta = true
    }
    if (!routes.has(record.route)) continue
    if (record.type === 'route') {
      if (record.coverage?.groups !== 'exact') {
        throw new Error(
          `the analyzer gave no chunk groups for ${record.route}, so it can't be measured`,
        )
      }
      seen.add(record.route)
    } else if (record.type === 'part' && CLIENT_JS.test(record.filename)) {
      addPart(parts, record)
    } else if (record.type === 'group' && record.kind !== 'async') {
      const files = firstLoad.get(record.route) ?? new Set()
      for (const file of record.outputs) if (CLIENT_JS.test(file)) files.add(file)
      firstLoad.set(record.route, files)
    }
  }
  if (!meta) throw new Error(`the analyzer export has no meta record, so its schema is unknown`)
  const measured = {}
  for (const route of [...routes].sort()) {
    if (!seen.has(route)) throw new Error(`the analyzer did not report ${route}`)
    const files = parts.get(route) ?? new Map()
    let bytes = 0
    for (const file of firstLoad.get(route) ?? []) {
      for (const size of files.get(file)?.values() ?? []) bytes += size
    }
    measured[route] = bytes
  }
  return measured
}

/**
 * The snapshot `next analyze export` reads (the newest in the history), refused when it is older
 * than the build: `next build` keeps `.next/diagnostics`, so a plain build after an analyzed one
 * would leave the old snapshot in place. Next writes the snapshot after the build's `BUILD_ID`.
 */
export function freshSnapshot(history, buildTimeMs) {
  const newest = history?.snapshots?.[0]
  if (!newest) throw new Error(`the build has no analyzer snapshot: ${ANALYZE_FIRST}`)
  if (Date.parse(newest.createdAt) < Math.floor(buildTimeMs)) {
    throw new Error(
      `the analyzer snapshot (${newest.createdAt}) is older than the build in .next ` +
        `(${new Date(buildTimeMs).toISOString()}), so it would measure old code: ${ANALYZE_FIRST}`,
    )
  }
  return newest.name
}

function readFresh(root) {
  const read = (file) => fs.readFileSync(path.join(root, '.next', file))
  let buildTimeMs
  let history
  try {
    buildTimeMs = fs.statSync(path.join(root, '.next/BUILD_ID')).mtimeMs
    history = JSON.parse(read('diagnostics/analyze/history/history.json').toString('utf8'))
  } catch {
    throw new Error(`.next holds no build with its analyzer snapshot: ${ANALYZE_FIRST}`)
  }
  return freshSnapshot(history, buildTimeMs)
}

/** The analyzer's records, streamed from `next analyze export` on the named snapshot in `.next`. */
async function* exportRecords(root, snapshot) {
  const child = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'analyze', 'export', '--snapshot', snapshot],
    { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] },
  )
  const exited = new Promise((resolve) => child.on('close', resolve))
  for await (const line of readline.createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    if (line) yield JSON.parse(line)
  }
  const status = await exited
  if (status !== 0) throw new Error(`next analyze export failed: ${ANALYZE_FIRST}`)
}

/** Measures every page the budget file gates, from the fresh analyzer snapshot in `root/.next`. */
export async function measure(root, budget) {
  const snapshot = readFresh(root)
  const { collectRoutes } = await import('../reference/routes.mjs')
  const routes = pageRoutes(collectRoutes(root))
  for (const route of Object.keys(budget.notGated ?? {})) routes.delete(route)
  return firstLoadByRoute(exportRecords(root, snapshot), routes, snapshot)
}
