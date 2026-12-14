/**
 * The JavaScript budget (#926, under the lazy-loading epic #2034): how much client JavaScript each
 * public page loads first, from Next.js's own bundle analyzer, against a checked-in budget per page.
 *
 * The production build runs with `--analyze`, and `next analyze export` streams its graph as JSON
 * Lines. A page's first load is every client `.js` file in its non-lazy chunk groups (the runtime
 * and what its layouts and page render); a part behind `next/dynamic` sits in an `async` group and
 * is not counted. Sizes are the analyzer's compressed sizes (gzip, per module), in kB of 1,000
 * bytes. The pages are the routes reference's (`scripts/reference/routes.mjs`).
 *
 *   node scripts/js-budget.mjs                       measure, then check (`npm run budget:js`)
 *   node scripts/js-budget.mjs measure --out <file>  measure only (CI's build job)
 *   node scripts/js-budget.mjs check --measured <f>  check a saved measurement (CI's budget job)
 *   node scripts/js-budget.mjs --write               set every budget to today's size plus margin
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const BUDGET_FILE = 'scripts/js-budget.json'
const KB = 1000
const CLIENT_JS = /^\[client-fs\]\/.*\.js$/

/** The pages of the routes reference, as the analyzer names them: a `@slot` folder adds no segment. */
export function pageRoutes(rows) {
  return new Set(
    rows.filter((row) => row.kind === 'page').map((row) => row.url.replace(/\/@[^/]+/g, '') || '/'),
  )
}

/**
 * Compressed bytes of first-load client JavaScript for each of `routes`, from the analyzer's records
 * (an iterable or async iterable). Fails rather than guess when a route is missing or unmeasurable.
 */
export async function firstLoadByRoute(records, routes) {
  const parts = new Map() // route -> file -> compressed bytes
  const firstLoad = new Map() // route -> files its non-lazy groups load
  const seen = new Set()
  for await (const record of records) {
    if (record.type === 'meta' && record.schema_version !== 1) {
      throw new Error(`the analyzer export is schema ${record.schema_version}; this reads schema 1`)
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
      const files = parts.get(record.route) ?? new Map()
      files.set(record.filename, (files.get(record.filename) ?? 0) + record.compressed_size)
      parts.set(record.route, files)
    } else if (record.type === 'group' && record.kind !== 'async') {
      const files = firstLoad.get(record.route) ?? new Set()
      for (const file of record.outputs) if (CLIENT_JS.test(file)) files.add(file)
      firstLoad.set(record.route, files)
    }
  }
  const measured = {}
  for (const route of [...routes].sort()) {
    if (!seen.has(route)) throw new Error(`the analyzer did not report ${route}`)
    const files = parts.get(route) ?? new Map()
    measured[route] = [...(firstLoad.get(route) ?? [])].reduce(
      (sum, file) => sum + (files.get(file) ?? 0),
      0,
    )
  }
  return measured
}

/** A budget per page: its measured size plus `marginPercent`, rounded up to a whole kB. */
export function budgetsFrom(measured, marginPercent) {
  return Object.fromEntries(
    Object.entries(measured).map(([route, bytes]) => [
      route,
      Math.ceil((bytes * (1 + marginPercent / 100)) / KB),
    ]),
  )
}

/** Measured sizes against the budget file: what is over, unbudgeted, gone, or could be lowered. */
export function compareWithBudgets(measured, budget) {
  const fresh = budgetsFrom(measured, budget.marginPercent)
  const rows = Object.entries(measured)
    .filter(([route]) => route in budget.routes)
    .map(([route, bytes]) => ({ route, bytes, budgetKB: budget.routes[route] }))
    .sort((a, b) => b.bytes - a.bytes || a.route.localeCompare(b.route))
  const over = rows.filter((row) => row.bytes > row.budgetKB * KB)
  const unbudgeted = Object.keys(measured)
    .filter((route) => !(route in budget.routes))
    .sort()
  const gone = Object.keys(budget.routes)
    .filter((route) => !(route in measured))
    .sort()
  const canLower = rows.filter((row) => fresh[row.route] < row.budgetKB)
  return {
    rows,
    over,
    unbudgeted,
    gone,
    canLower,
    passed: over.length + unbudgeted.length + gone.length === 0,
  }
}

const kB = (bytes) => `${Number((bytes / KB).toFixed(1))} kB`

/** The log: each problem with its fix, a hint where a budget can come down, then one summary line. */
export function reportLines(result) {
  const lines = []
  for (const { route, bytes, budgetKB } of result.over) {
    lines.push(
      `${route} loads ${kB(bytes)} of JavaScript, over its budget of ${budgetKB} kB. ` +
        'Load its heavy parts lazily, as a client island behind next/dynamic (the loading model, ' +
        `#2035), or raise its budget in ${BUDGET_FILE} and give the reason in the pull request.`,
    )
  }
  for (const route of result.unbudgeted) {
    lines.push(
      `${route} has no budget. Add it to ${BUDGET_FILE}: \`npm run budget:js -- --write\` ` +
        'sets every budget to the size measured now plus the margin.',
    )
  }
  for (const route of result.gone) {
    lines.push(`${route} has a budget but no page. Remove its line from ${BUDGET_FILE}.`)
  }
  for (const { route, bytes, budgetKB } of result.canLower) {
    lines.push(
      `${route} now loads ${kB(bytes)}, well under its ${budgetKB} kB budget: lower it ` +
        '(`npm run budget:js -- --write`) so the room is not used up by accident.',
    )
  }
  const problems = [
    result.over.length && `${result.over.length} over budget`,
    result.unbudgeted.length && `${result.unbudgeted.length} without a budget`,
    result.gone.length && `${result.gone.length} gone`,
  ].filter(Boolean)
  const pages = `${result.rows.length} page${result.rows.length === 1 ? '' : 's'}`
  lines.push(
    result.passed
      ? `JavaScript budget: passed, ${pages} within budget`
      : `JavaScript budget: failed, ${problems.join(', ')}`,
  )
  return lines
}

/** A Markdown table for the job summary, biggest page first. */
export function summaryTable(result) {
  const lines = [
    '| Page | First-load JavaScript (gzip) | Budget | Room left |',
    '| --- | --- | --- | --- |',
    ...result.rows.map(
      ({ route, bytes, budgetKB }) =>
        `| \`${route}\` | ${kB(bytes)} | ${budgetKB} kB | ${kB(budgetKB * KB - bytes)} |`,
    ),
  ]
  return lines.join('\n')
}

/** The analyzer's records, streamed from `next analyze export` on the latest snapshot in `.next`. */
async function* exportRecords(root) {
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'analyze', 'export'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const exited = new Promise((resolve) => child.on('close', resolve))
  for await (const line of readline.createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    if (line) yield JSON.parse(line)
  }
  const status = await exited
  if (status !== 0) {
    throw new Error(
      'next analyze export failed: build with `npm run build -- --analyze` first, so .next holds ' +
        'the analyzer snapshot',
    )
  }
}

async function measure(root) {
  const { collectRoutes } = await import('./reference/routes.mjs')
  const budget = readBudget(root)
  const routes = pageRoutes(collectRoutes(root))
  for (const route of Object.keys(budget.notGated ?? {})) routes.delete(route)
  return firstLoadByRoute(exportRecords(root), routes)
}

function readBudget(root) {
  return JSON.parse(fs.readFileSync(path.join(root, BUDGET_FILE), 'utf8'))
}

function option(args, name) {
  const at = args.indexOf(name)
  if (at === -1) return undefined
  const value = args[at + 1]
  if (!value || value.startsWith('--')) throw new Error(`${name} needs a file after it`)
  return value
}

async function main(args) {
  const command = ['measure', 'check'].includes(args[0]) ? args[0] : 'both'
  const savedMeasurement = option(args, '--measured')
  const measured = savedMeasurement
    ? JSON.parse(fs.readFileSync(savedMeasurement, 'utf8'))
    : await measure(ROOT)
  const out = option(args, '--out')
  if (out) fs.writeFileSync(out, `${JSON.stringify(measured, null, 2)}\n`)
  if (command === 'measure') {
    if (!out) console.log(JSON.stringify(measured, null, 2))
    return 0
  }

  const budget = readBudget(ROOT)
  if (args.includes('--write')) {
    budget.routes = budgetsFrom(measured, budget.marginPercent)
    fs.writeFileSync(path.join(ROOT, BUDGET_FILE), `${JSON.stringify(budget, null, 2)}\n`)
    console.log(`Wrote ${Object.keys(budget.routes).length} budgets to ${BUDGET_FILE}`)
    return 0
  }
  const result = compareWithBudgets(measured, budget)
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## JavaScript budget\n\n${summaryTable(result)}\n\n${reportLines(result).join('\n\n')}\n`,
    )
  }
  for (const line of reportLines(result)) console.log(line)
  return result.passed ? 0 : 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (status) => process.exit(status),
    (error) => {
      console.error(`JavaScript budget: ${error.message}`)
      process.exit(1)
    },
  )
}
