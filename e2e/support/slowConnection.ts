import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'

import { E2E } from './settings.mjs'

/** How slow the connection is: the wait before each answer starts, and how its body trickles in */
export type Slowness = {
  /** Before the first byte of any answer, in ms */
  firstByte: number
  /** Bytes in each piece of a page's body */
  chunk: number
  /** Between two pieces, in ms */
  gap: number
}

/** A phone on a weak signal: answers start late and a page arrives a few kilobytes at a time */
export const WEAK_SIGNAL: Slowness = { firstByte: 400, chunk: 4096, gap: 60 }

const bodyOf = (request: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const parts: Buffer[] = []
    request.on('data', (part: Buffer) => parts.push(part))
    request.on('end', () => resolve(Buffer.concat(parts)))
    request.on('error', reject)
  })

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * A slow road to the test server (#1844): every request goes on to it, and every answer comes back
 * late and in small pieces, so the browser shows a page while it is still arriving, as a phone on a
 * weak signal does. Browsers' own throttling only exists in Chromium; this works in WebKit too.
 * Pages reached through it are on its own address (`origin`); their links are relative, so the whole
 * visit goes the slow way.
 */
export async function slowConnection(slowness: Slowness = WEAK_SIGNAL) {
  const server = createServer(async (request, response) => {
    try {
      const headers = new Headers()
      for (const [name, value] of Object.entries(request.headers)) {
        if (name === 'host' || value === undefined) continue
        headers.set(name, Array.isArray(value) ? value.join(', ') : value)
      }
      const method = request.method ?? 'GET'
      const body =
        method === 'GET' || method === 'HEAD' ? undefined : new Uint8Array(await bodyOf(request))
      const answer = await fetch(new URL(request.url ?? '/', E2E.baseURL), {
        method,
        headers,
        body,
        redirect: 'manual',
      })
      await wait(slowness.firstByte)

      // The body is passed on unpacked, so its length and packing no longer apply
      const passOn: Record<string, string | string[]> = {}
      answer.headers.forEach((value, name) => {
        if (['content-length', 'content-encoding', 'transfer-encoding'].includes(name)) return
        passOn[name] = name === 'set-cookie' ? answer.headers.getSetCookie() : value
      })
      response.writeHead(answer.status, passOn)
      const bytes = Buffer.from(await answer.arrayBuffer())
      for (let at = 0; at < bytes.length; at += slowness.chunk) {
        if (at > 0) await wait(slowness.gap)
        response.write(bytes.subarray(at, at + slowness.chunk))
      }
      response.end()
    } catch {
      if (!response.headersSent) response.writeHead(502)
      response.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve))
  const { port } = server.address() as AddressInfo
  return {
    origin: `http://localhost:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
