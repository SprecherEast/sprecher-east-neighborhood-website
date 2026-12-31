/*
 * How the in-memory fakes forget stored rows (#1902): a forgotten row leaves a gap, so each
 * browser's copy still names its own row by position, and a copy that names a gap finds nothing.
 */

/** Forgets each row of `rows` that `gone` picks, in place, and says how many. */
export function forgetRows<Row>(rows: (Row | undefined)[], gone: (row: Row) => boolean): number {
  let forgotten = 0
  rows.forEach((row, index) => {
    if (row === undefined || !gone(row)) return
    rows[index] = undefined
    forgotten += 1
  })
  return forgotten
}
