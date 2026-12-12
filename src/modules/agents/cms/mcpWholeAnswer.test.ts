import type { PayloadHandler, PayloadRequest } from 'payload'
import { describe, expect, it } from 'vitest'

import { answerWhenDone } from './mcpWholeAnswer'

const req = {} as PayloadRequest

/** An answer handed back at once, whose body is written later, as `mcp-handler` answers. */
function streamingHandler(chunks: string[], init: ResponseInit, written: string[]) {
  const handler: PayloadHandler = async () => {
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        for (const chunk of chunks) {
          await new Promise((resolve) => setTimeout(resolve, 5))
          written.push(chunk)
          controller.enqueue(encoder.encode(chunk))
        }
        controller.close()
      },
    })
    return new Response(body, init)
  }
  return handler
}

describe('answerWhenDone', () => {
  it('hands the answer back only once its whole body is written', async () => {
    const written: string[] = []
    const handler = streamingHandler(['event: message\n', 'data: {}\n\n'], { status: 200 }, written)
    const answer = await answerWhenDone(handler)(req)
    expect(written).toEqual(['event: message\n', 'data: {}\n\n'])
    expect(await answer.text()).toBe('event: message\ndata: {}\n\n')
  })

  it('keeps the status and headers', async () => {
    const handler = streamingHandler(
      ['{}'],
      { status: 403, headers: { 'WWW-Authenticate': 'Bearer error="insufficient_scope"' } },
      [],
    )
    const answer = await answerWhenDone(handler)(req)
    expect(answer.status).toBe(403)
    expect(answer.headers.get('WWW-Authenticate')).toBe('Bearer error="insufficient_scope"')
  })

  it('answers with no body when nothing was written', async () => {
    const answer = await answerWhenDone(streamingHandler([], { status: 202 }, []))(req)
    expect(answer.status).toBe(202)
    expect(answer.body).toBeNull()
  })
})
