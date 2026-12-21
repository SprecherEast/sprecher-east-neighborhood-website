import { describe, expect, it } from 'vitest'

import type { AccountNotes } from '../domain/ports'

/** A notes port under test, with what it sent and a way to make its next send fail. */
export type AccountNotesHarness = {
  notes: AccountNotes
  /** The address of each note sent so far, in order. */
  sentTo(): string[]
  /** Makes the next note reject with `error`, sending nothing. */
  failNext(error: Error): void
}

const TO = 'ada@example.com'
const AT = new Date('2026-11-19T23:05:00.000Z')

/** One call of each note, with facts the core could hand it. */
const EACH_NOTE: Record<keyof AccountNotes, (notes: AccountNotes) => Promise<void>> = {
  passkeyAdded: (notes) => notes.passkeyAdded({ to: TO, label: 'Kitchen tablet', at: AT }),
  passkeyRemoved: (notes) => notes.passkeyRemoved({ to: TO, label: 'Kitchen tablet', at: AT }),
  googleConnected: (notes) => notes.googleConnected({ to: TO, at: AT }),
  googleDisconnected: (notes) => notes.googleDisconnected({ to: TO, at: AT }),
  passwordReset: (notes) =>
    notes.passwordReset({
      to: TO,
      at: AT,
      providers: ['google'],
      passkeys: [{ label: 'Work key', addedAt: AT }],
    }),
}

/**
 * The notes port's shared contract (#1982, #2107), run on the adapter and on the recording double,
 * as `refactor-to-ports` asks, so the double the use-case tests trust can't drift from the real
 * adapter: every note goes once, to the one address the core named, and a failed send rejects and
 * sends nothing. What each note says is the adapter's alone, pinned by `data/accountNotes.test.ts`.
 */
export function describeAccountNotes(name: string, harness: () => AccountNotesHarness) {
  describe(`the notes port's contract: ${name}`, () => {
    it.each(Object.keys(EACH_NOTE) as Array<keyof AccountNotes>)(
      '%s goes once, to the address the core named only',
      async (note) => {
        const port = harness()
        await expect(EACH_NOTE[note](port.notes)).resolves.toBeUndefined()
        expect(port.sentTo()).toEqual([TO])
      },
    )

    it('rejects a failed send with its error, sends nothing, and sends the next note', async () => {
      const port = harness()
      port.failNext(new Error('smtp down'))
      await expect(EACH_NOTE.googleConnected(port.notes)).rejects.toThrow('smtp down')
      expect(port.sentTo()).toEqual([])

      await EACH_NOTE.googleDisconnected(port.notes)
      expect(port.sentTo()).toEqual([TO])
    })
  })
}
