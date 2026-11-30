import { describe, expect, it } from 'vitest'

import { readPayload } from './payloads.mjs'

const files = {
  'src/app/api/thing/route.ts': `
    import { NextResponse } from 'next/server'
    export async function POST(request: Request) {
      const { title, count } = await request.json()
      const params = new URL(request.url).searchParams
      const page = params.get('page')
      return NextResponse.json({ id: 1, title: 'x', ok: true, tags: [] })
    }`,
  'src/modules/a/actions.ts': `
    import { signInSchema } from './domain/credentials'
    export async function signIn(input: unknown): Promise<Result<Failure>> {
      const parsed = signInSchema.safeParse(input)
      return parsed
    }
    export async function rename(id: number, to: { name: string; note?: string }): Promise<void> {}
    export async function other() { return Response.json({ nope: 1 }) }`,
  'src/modules/a/domain/credentials.ts': `
    import { z } from 'zod'
    export const signInSchema = z.strictObject({
      email: z.string().email(),
      password: z.string().min(1),
      rememberMe: z.boolean().default(false),
    })`,
}
const read = (file) => files[file] ?? ''
const rows = (fields) =>
  fields.map((f) => `${f.notes[0]} ${f.name}:${f.type}${f.required ? '' : '?'}`)

describe('readPayload', () => {
  it('reads the body keys, the query keys and the answer keys of a route handler', () => {
    const { fields, answers } = readPayload('src/app/api/thing/route.ts', '', read)
    expect(rows(fields)).toEqual([
      'query page:text',
      'response id:number',
      'response title:text',
      'response ok:yes/no',
      'response tags:list',
      'request title:value',
      'request count:value',
    ])
    expect(answers).toBe('')
  })

  it('follows a server action’s schema one import away, and names its declared answer', () => {
    const { fields, answers } = readPayload('src/modules/a/actions.ts', 'signIn', read)
    expect(rows(fields)).toEqual([
      'request email:text',
      'request password:text',
      'request rememberMe:yes/no?',
    ])
    expect(answers).toBe('Result<Failure>')
  })

  it('reads a server action’s typed parameters, and only the function it is asked about', () => {
    const { fields, answers } = readPayload('src/modules/a/actions.ts', 'rename', read)
    expect(rows(fields)).toEqual(['request id:number', 'request name:text', 'request note:text?'])
    expect(answers).toBe('')
  })

  it('gives nothing for a file it cannot read', () => {
    expect(readPayload('src/missing.ts', '', read)).toEqual({ fields: [], answers: '' })
  })
})
