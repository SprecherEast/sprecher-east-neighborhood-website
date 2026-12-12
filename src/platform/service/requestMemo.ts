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
 * Reads once per request for a function of one plain object: React compares arguments by identity,
 * so two callers asking the same question with two equal objects would each read. The key is the
 * object's JSON, so equal objects built the same way share one read.
 */
export function oncePerRequestByValue<Query extends object, R>(
  read: (query: Query) => R,
): (query: Query) => R {
  const once = cache((key: string) => read(JSON.parse(key) as Query))
  return (query) => once(JSON.stringify(query))
}
