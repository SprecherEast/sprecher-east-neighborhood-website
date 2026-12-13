import { describe, expect, it } from 'vitest'

import { joinContentChanged, type ContentChange } from './contentChanged'

const change: ContentChange = { area: 'events', type: 'event', id: 'potluck' }

describe('joinContentChanged', () => {
  it('tells every listener, in order, with the request', async () => {
    const heard: string[] = []
    const listener = (name: string) => ({
      announce: (_change: ContentChange, request?: unknown) =>
        void heard.push(`${name} ${request}`),
    })

    await joinContentChanged(listener('first'), listener('second')).announce(change, 'req')

    expect(heard).toEqual(['first req', 'second req'])
  })

  it('waits for one listener to finish before the next starts', async () => {
    const heard: string[] = []
    const slow = {
      announce: async () => {
        await Promise.resolve()
        heard.push('slow')
      },
    }
    const quick = { announce: () => void heard.push('quick') }

    await joinContentChanged(slow, quick).announce(change)

    expect(heard).toEqual(['slow', 'quick'])
  })

  it('tells every listener even when one fails, then throws that failure', async () => {
    const heard: string[] = []
    const failing = {
      announce: () => Promise.reject(new Error('The pages could not be refreshed.')),
    }
    const after = { announce: () => void heard.push('after') }

    await expect(joinContentChanged(failing, after).announce(change)).rejects.toThrow('refreshed')
    expect(heard).toEqual(['after'])
  })

  it('throws every failure together when several listeners fail', async () => {
    const failing = (message: string) => ({ announce: () => Promise.reject(new Error(message)) })

    const joined = joinContentChanged(failing('first'), failing('second'))
    const thrown = await Promise.resolve(joined.announce(change)).catch((error: unknown) => error)

    expect(thrown).toBeInstanceOf(AggregateError)
    expect((thrown as AggregateError).errors.map((e: Error) => e.message)).toEqual([
      'first',
      'second',
    ])
  })
})
