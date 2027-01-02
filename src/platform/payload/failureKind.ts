/** A database error's code (`SQLITE_BUSY`…), from the error or one it wraps; never its text. */
function errorCode(error: unknown): string | null {
  for (let e: unknown = error, depth = 0; e && depth < 4; depth++) {
    const code = (e as { code?: unknown }).code
    if (typeof code === 'string' && /^[A-Z][A-Z0-9_]*$/.test(code)) return code
    e = (e as { cause?: unknown }).cause
  }
  return null
}

/**
 * What kind of failure an error is, for a log: its class name and its database code, such as
 * `Error SQLITE_BUSY`. Never its message, since a failed query's lists its parameters, which can be
 * personal data (#274, #1936). The code matters: the class name of a failed query is only `Error`.
 * Several failures in one (`AggregateError`) are counted, with each kind named once.
 */
export function failureKind(error: unknown): string {
  if (error instanceof AggregateError) {
    const kinds = new Set(error.errors.map(failureKind))
    return `${error.errors.length} failures: ${[...kinds].join(', ')}`
  }
  const name = error instanceof Error ? error.name : 'Error'
  const code = errorCode(error)
  return code ? `${name} ${code}` : name
}
