/**
 * Judging the JavaScript budget (#926): measured first-load sizes against the checked-in budget per
 * page (`scripts/js-budget.json`), in kB of 1,000 bytes, and the report the check prints.
 */
export const BUDGET_FILE = 'scripts/js-budget.json'
const KB = 1000
/**
 * The hint to lower a budget shows only when the room left is more than this many margins: two
 * builds of the same commit differ by a few bytes and a page uses some of its margin as it changes,
 * so a smaller drop is noise, while one past twice the margin is a real shrink worth locking in.
 */
export const LOWER_AFTER_MARGINS = 2

/** A budget per page: its measured size plus `marginPercent`, rounded up to a whole kB. */
export function budgetsFrom(measured, marginPercent) {
  return Object.fromEntries(
    Object.entries(measured).map(([route, bytes]) => [
      route,
      Math.ceil((bytes * (1 + marginPercent / 100)) / KB),
    ]),
  )
}

/**
 * The budgets `--write` keeps: a page with no budget gets one, a budget the page has shrunk under
 * comes down, and a budget is never raised (raising stays a hand edit with its reason in the pull
 * request). A budget whose page is gone is dropped.
 */
export function updatedBudgets(measured, budget) {
  const fresh = budgetsFrom(measured, budget.marginPercent)
  const routes = {}
  const changes = { added: [], lowered: [], kept: [], dropped: [] }
  for (const route of Object.keys(fresh).sort()) {
    const current = budget.routes[route]
    if (current === undefined) changes.added.push(route)
    else if (fresh[route] < current) changes.lowered.push(route)
    else changes.kept.push(route)
    routes[route] = current === undefined ? fresh[route] : Math.min(current, fresh[route])
  }
  changes.dropped = Object.keys(budget.routes)
    .filter((route) => !(route in fresh))
    .sort()
  return { routes, changes }
}

/** Measured sizes against the budget file: what is over, unbudgeted, gone, or could be lowered. */
export function compareWithBudgets(measured, budget) {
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
  const canLower = rows.filter(
    (row) =>
      row.budgetKB * KB - row.bytes >
      (LOWER_AFTER_MARGINS * row.budgetKB * KB * budget.marginPercent) / 100,
  )
  return {
    rows,
    over,
    unbudgeted,
    gone,
    canLower,
    passed: rows.length > 0 && over.length + unbudgeted.length + gone.length === 0,
  }
}

const kB = (bytes) => `${Number((bytes / KB).toFixed(1))} kB`
const WRITE = '`npm run budget:js -- --write`'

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
      `${route} has no budget. Add it to ${BUDGET_FILE}: ${WRITE} gives each page without one ` +
        'its size measured now plus the margin, and never raises a budget.',
    )
  }
  for (const route of result.gone) {
    lines.push(`${route} has a budget but no page. Remove its line from ${BUDGET_FILE}.`)
  }
  for (const { route, bytes, budgetKB } of result.canLower) {
    lines.push(
      `${route} now loads ${kB(bytes)}, well under its ${budgetKB} kB budget: lower it ` +
        `(${WRITE}) so the room is not used up by accident.`,
    )
  }
  const problems = [
    result.rows.length === 0 && 'no page measured',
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

/** What `--write` did, one line per kind of change. */
export function writeLines({ changes }) {
  const list = (routes) => routes.join(', ')
  return [
    changes.added.length && `Added ${changes.added.length}: ${list(changes.added)}`,
    changes.lowered.length && `Lowered ${changes.lowered.length}: ${list(changes.lowered)}`,
    changes.dropped.length && `Dropped ${changes.dropped.length}: ${list(changes.dropped)}`,
    `Kept ${changes.kept.length} (a budget is raised only by hand, with the reason in the PR)`,
  ].filter(Boolean)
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
