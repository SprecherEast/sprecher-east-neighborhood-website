/**
 * The JavaScript budget (#926, under the lazy-loading epic #2034): how much client JavaScript each
 * public page loads first, from Next.js's own bundle analyzer, against a checked-in budget per page.
 * Measuring is in `js-budget/measure.mjs`, judging in `js-budget/budgets.mjs`.
 *
 *   node scripts/js-budget.mjs                       measure, then check (`npm run budget:js`)
 *   node scripts/js-budget.mjs measure --out <file>  measure only (CI's build job)
 *   node scripts/js-budget.mjs check --measured <f>  check a saved measurement (CI's budget job)
 *   node scripts/js-budget.mjs --write               add missing budgets and lower shrunk ones
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import {
  BUDGET_FILE,
  compareWithBudgets,
  reportLines,
  summaryTable,
  updatedBudgets,
  writeLines,
} from './js-budget/budgets.mjs'
import { measure } from './js-budget/measure.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const COMMANDS = ['measure', 'check']

/** The command line, strictly: an unknown option or a stray word is an error, not ignored. */
export function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      measured: { type: 'string' },
      write: { type: 'boolean', default: false },
    },
  })
  if (positionals.length > 1 || (positionals[0] && !COMMANDS.includes(positionals[0]))) {
    throw new Error(`unknown command ${positionals.join(' ')}: use measure, check or none`)
  }
  const command = positionals[0] ?? 'both'
  if (command === 'measure' && (values.write || values.measured)) {
    throw new Error('measure takes only --out')
  }
  if (command === 'check' && !values.measured) throw new Error('check needs --measured <file>')
  return { command, out: values.out, measured: values.measured, write: values.write }
}

/** A saved measurement: an object of page to whole bytes, refused when empty or malformed. */
export function readMeasured(text, file) {
  let measured
  try {
    measured = JSON.parse(text)
  } catch {
    throw new Error(`${file} is not JSON`)
  }
  const entries = measured && typeof measured === 'object' ? Object.entries(measured) : []
  if (Array.isArray(measured) || entries.length === 0) {
    throw new Error(`${file} holds no measured pages`)
  }
  for (const [route, bytes] of entries) {
    if (!Number.isInteger(bytes) || bytes < 0) throw new Error(`${file}: ${route} has no size`)
  }
  return measured
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/** Runs the command line against the repository at `root`; resolves to the exit status. */
export async function main(argv, root = ROOT, log = console.log) {
  const options = parseOptions(argv)
  const budgetPath = path.join(root, BUDGET_FILE)
  const budget = readJson(budgetPath)
  const measured = options.measured
    ? readMeasured(fs.readFileSync(options.measured, 'utf8'), options.measured)
    : await measure(root, budget)
  if (options.out) fs.writeFileSync(options.out, `${JSON.stringify(measured, null, 2)}\n`)
  if (options.command === 'measure') {
    if (!options.out) log(JSON.stringify(measured, null, 2))
    return 0
  }

  if (options.write) {
    const update = updatedBudgets(measured, budget)
    fs.writeFileSync(
      budgetPath,
      `${JSON.stringify({ ...budget, routes: update.routes }, null, 2)}\n`,
    )
    for (const line of writeLines(update)) log(line)
    return 0
  }
  const result = compareWithBudgets(measured, budget)
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## JavaScript budget\n\n${summaryTable(result)}\n\n${reportLines(result).join('\n\n')}\n`,
    )
  }
  for (const line of reportLines(result)) log(line)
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
