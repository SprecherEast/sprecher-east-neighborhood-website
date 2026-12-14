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
 * come back as something else, or not at all, so the type refuses them. JSON writes `-0` as `0`,
 * the same number to `===`, so the two are one question and the function is handed `0`.
 */
type JsonValue = string | number | boolean | null | readonly JsonValue[] | JsonObject

/**
 * An object of JSON values. A field left `undefined` is the same question as one left out. A query
 * type is a type alias, not an `interface`: an interface has no index signature, so it never
 * matches this type.
 */
type JsonObject = { readonly [field: string]: JsonValue | undefined }

/**
 * Reads once per request for a function of one plain object of JSON values: React compares
 * arguments by identity, so two callers asking the same question with two equal objects would each
 * read. The key is the object's JSON with every object's fields in sorted order, so equal objects
 * share one read however they were built. Anything JSON would drop or change is refused rather
 * than keyed, so two different questions never share a key. The function gets a copy of the
 * object back from that JSON.
 *
 * A refused query throws a `TypeError` synchronously, before anything is read, not as a rejected
 * promise: a caller that should fail softly awaits the call inside an `async` function.
 */
export function oncePerRequestByValue<Query extends JsonObject, R>(
  read: (query: Query) => R,
): (query: Query) => R {
  const once = cache((key: string) => read(JSON.parse(key) as Query))
  return (query) => once(requestKey(query, new Set(), 0))
}

/** Deeper than any query needs, and far short of the stack's limit. */
const MAX_DEPTH = 32

/** Names no value, so nothing a visitor typed reaches a log. */
const NOT_JSON =
  'oncePerRequestByValue: a query holds only JSON values, at most 32 deep, with no loop'

/**
 * The query's JSON with each object's fields sorted by name. A value JSON would change or drop
 * (a `Date`, a `Map`, a `bigint`, `NaN`, an empty slot in a list, a symbol or hidden field, a list
 * with fields of its own), a loop, or nesting past `MAX_DEPTH` throws a `TypeError`, should a cast
 * have slipped it past the type: answering it would hand the read a different question, or
 * overflow the stack. `ancestors` holds the lists and objects that contain this one.
 */
function requestKey(value: unknown, ancestors: Set<object>, depth: number): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value)
  }
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value)
  if (typeof value !== 'object' || depth >= MAX_DEPTH || ancestors.has(value)) {
    throw new TypeError(NOT_JSON)
  }
  ancestors.add(value)
  const key = Array.isArray(value)
    ? listKey(value, ancestors, depth)
    : objectKey(value, ancestors, depth)
  ancestors.delete(value)
  return key
}

function listKey(list: unknown[], ancestors: Set<object>, depth: number): string {
  if (!isPlainList(list)) throw new TypeError(NOT_JSON)
  return `[${list.map((item) => requestKey(item, ancestors, depth + 1)).join(',')}]`
}

function objectKey(value: object, ancestors: Set<object>, depth: number): string {
  if (!isPlainObject(value)) throw new TypeError(NOT_JSON)
  const fields = Object.keys(value)
    .filter((field) => value[field] !== undefined)
    .sort()
    .map((field) => `${JSON.stringify(field)}:${requestKey(value[field], ancestors, depth + 1)}`)
  return `{${fields.join(',')}}`
}

/** A plain array whose only own keys are its indexes, none of them empty, and `length`. */
function isPlainList(list: unknown[]): boolean {
  if (Object.getPrototypeOf(list) !== Array.prototype) return false
  const keys = Reflect.ownKeys(list)
  if (keys.length !== list.length + 1) return false
  for (let index = 0; index < list.length; index += 1) {
    if (!Object.hasOwn(list, index)) return false
  }
  return true
}

/** A plain object whose own keys are all enumerable text: JSON drops a symbol or hidden field. */
function isPlainObject(value: object): value is Record<string, unknown> {
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return false
  return Reflect.ownKeys(value).length === Object.keys(value).length
}
