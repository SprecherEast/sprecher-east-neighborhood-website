import 'server-only'

import { cache } from 'react'

/**
 * The React adapter of the Per-request memo (decision 0026 §3.2, item 9, #1858): a read shared by
 * everything that asks the same question while one request is served, and forgotten when it ends.
 * A use case never imports it: the entry file (`server.ts`) wraps the use case where it binds it.
 * React's `cache` only remembers inside a server request; elsewhere it just calls through.
 */

/**
 * Reads once per request. For a function of no argument or of plain values (strings, numbers),
 * which React matches by identity. A failed read fails every asker, as it did the first.
 */
export function oncePerRequest<Args extends Array<string | number | boolean | null | undefined>, R>(
  read: (...args: Args) => R,
): (...args: Args) => R {
  return cache(read)
}

/**
 * A value JSON gives back exactly as it was: text, a finite number, true or false, null, a list of
 * these or an object of these. A `Date`, a `Map`, a `bigint`, a function or a class instance would
 * come back as something else, or not at all, so the type refuses them.
 */
type JsonValue = string | number | boolean | null | readonly JsonValue[] | JsonObject

/** An object of JSON values. A field left `undefined` is the same question as one left out. */
type JsonObject = { readonly [field: string]: JsonValue | undefined }

/**
 * Reads once per request for a function of one plain object of JSON values: React compares
 * arguments by identity, so two callers asking the same question with two equal objects would each
 * read. The key is the object's JSON with every object's fields in sorted order, so equal objects
 * share one read however they were built, and two different questions never share a key. The
 * function gets a copy of the object back from that JSON.
 */
export function oncePerRequestByValue<Query extends JsonObject, R>(
  read: (query: Query) => R,
): (query: Query) => R {
  const once = cache((key: string) => read(JSON.parse(key) as Query))
  return (query) => once(requestKey(query))
}

/**
 * The query's JSON with each object's fields sorted by name. A value JSON would change (a `Date`,
 * a `Map`, a `bigint`, `NaN`, an empty slot in a list) throws a `TypeError`, should a cast have
 * slipped it past the type: answering it would hand the read a different question. The message
 * names no value, so nothing a visitor typed reaches a log.
 */
function requestKey(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value)
  }
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value)
  if (Array.isArray(value)) return `[${Array.from(value, requestKey).join(',')}]`
  if (isPlainObject(value)) {
    const fields = Object.keys(value)
      .filter((field) => value[field] !== undefined)
      .sort()
      .map((field) => `${JSON.stringify(field)}:${requestKey(value[field])}`)
    return `{${fields.join(',')}}`
  }
  throw new TypeError('oncePerRequestByValue: a query holds only JSON values')
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
