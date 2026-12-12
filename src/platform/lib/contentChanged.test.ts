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

  it('stops at a listener that fails, as any step after the save does', async () => {
    const heard: string[] = []
    const failing = {
      announce: () => Promise.reject(new Error('The pages could not be refreshed.')),
    }
    const after = { announce: () => void heard.push('after') }

    await expect(joinContentChanged(failing, after).announce(change)).rejects.toThrow('refreshed')
    expect(heard).toEqual([])
  })
})
