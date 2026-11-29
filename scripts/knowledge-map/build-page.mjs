#!/usr/bin/env node
/**
 * Builds the system map page (#1463): one self-contained HTML file that draws the scanner's graph.
 *
 *   npm run knowledge:page                          scan, then write developer/public/map/index.html
 *   npm run knowledge:page -- --out some/file.html  write it somewhere else
 *   npm run knowledge:page -- --no-scan             use the graph and extras already on disk
 *
 * The scan comes first (`npm run knowledge:map`, then its `--extras` for the change history and the
 * open-issue snapshot), because `docs/knowledge/graph.json` is never committed (#1581). The history
 * or the snapshot can be missing (a release build has no `.git` unless KNOWLEDGE_MAP_GIT_DIR names the
 * checkout's, a runner no token): the page says so and still builds. The page is a tool for the people and AI agents building the site: it makes no
 * network request when it loads, carries nothing private (the repository is public) and is never
 * edited by hand. The template and its data reader are in `page/`.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { themeLocalStorageKey } from '../../src/platform/theme/theme'
import { buildPageData } from './page/readGraph.mjs'

export const DEFAULT_OUT = 'developer/public/map/index.html'
export const BUILD_COMMAND = 'npm run knowledge:page'
const GRAPH_FILE = 'docs/knowledge/graph.json'
const EXTRAS_DIR = '.knowledge-map'
const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'page', 'template.html')

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** JSON for a `<script>` tag: nothing in it can close the tag or start a comment. */
const safeJson = (value) =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')

/** The page as text: the template with its title, theme key and data filled in. Pure. */
export function renderPage({ data, template, themeKey }) {
  for (const marker of ['/*@@TITLE@@*/', '/*@@DATA@@*/', '/*@@THEME_KEY@@*/']) {
    if (!template.includes(marker)) throw new Error(`the template is missing the ${marker} marker`)
  }
  return template
    .replace('/*@@TITLE@@*/', () => escapeHtml(data.meta.title))
    .replaceAll('/*@@THEME_KEY@@*/', () => themeKey)
    .replace('/*@@DATA@@*/', () => safeJson(data))
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const readOptional = (file) => (fs.existsSync(file) ? readJson(file) : null)

/** What the scan wrote: the graph, and the history and snapshot when they were read. */
export function readInputs(root) {
  const graphFile = path.join(root, GRAPH_FILE)
  if (!fs.existsSync(graphFile)) {
    throw new Error(`${GRAPH_FILE} is missing: run \`npm run knowledge:map\` first`)
  }
  return {
    graph: readJson(graphFile),
    history: readOptional(path.join(root, EXTRAS_DIR, 'history.json')),
    snapshot: readOptional(path.join(root, EXTRAS_DIR, 'snapshot.json')),
  }
}

const runNpm = (args, root, env = {}) =>
  execFileSync('npm', args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'inherit', 'inherit'],
  })

/**
 * Runs the command in `root`. `scan(args)` runs an npm script (replaced in tests); `now()` gives the
 * build time. Returns the exit code.
 */
export function execute({
  argv,
  root,
  scan = (args, env) => runNpm(args, root, env),
  now = () => new Date(),
  log = console.log,
  env = process.env,
}) {
  const flag = (name) => {
    const i = argv.indexOf(name)
    return i === -1 ? undefined : argv[i + 1]
  }
  const out = path.resolve(root, flag('--out') ?? DEFAULT_OUT)

  if (!argv.includes('--no-scan')) {
    scan(['run', 'knowledge:map'])
    try {
      // A release is built from a copy of the files with no `.git`: the caller names the checkout's
      // git folder, which only the history needs
      scan(
        ['run', 'knowledge:map', '--', '--extras'],
        env.KNOWLEDGE_MAP_GIT_DIR ? { GIT_DIR: env.KNOWLEDGE_MAP_GIT_DIR } : {},
      )
    } catch {
      log('The change history and the open issues could not be read: the page says so and builds.')
    }
  }
  const { graph, history, snapshot } = readInputs(root)
  const data = buildPageData({
    graph,
    history,
    snapshot,
    builtAt: now().toISOString(),
    buildCommand: BUILD_COMMAND,
  })
  const html = renderPage({
    data,
    template: fs.readFileSync(TEMPLATE, 'utf8'),
    themeKey: themeLocalStorageKey,
  })
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, html)
  log(
    `Wrote ${path.relative(root, out)} (${(html.length / 1024).toFixed(0)} KB, ${data.nodes.length} parts, ${graph.edges.length} relationships).`,
  )
  return 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    process.exitCode = execute({ argv: process.argv.slice(2), root: process.cwd() })
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
