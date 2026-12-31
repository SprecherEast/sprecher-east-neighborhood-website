import type { AccountNotes } from '../domain/ports'

/** One note as the core asked for it: which note, and the facts it handed the port. */
export type RecordedNote = {
  [Note in keyof AccountNotes]: { note: Note } & Parameters<AccountNotes[Note]>[0]
}[keyof AccountNotes]

/**
 * The notes port for tests (#1982): it records which note the core asked for, to whom and with
 * which facts, instead of writing and sending it, and can fail once. What each note says is the
 * adapter's, pinned by its contract (`data/accountNotes.test.ts`), so a use-case test checks only
 * that the right note goes to the right address with the right facts.
 */
export type RecordingAccountNotes = AccountNotes & {
  /** The notes asked for so far, in order. */
  readonly sent: RecordedNote[]
  /** Makes the next note reject with `error`, without recording it. */
  failNext(error: Error): void
}

export function recordingAccountNotes(): RecordingAccountNotes {
  const sent: RecordedNote[] = []
  let failure: Error | null = null
  const record = async (note: RecordedNote) => {
    if (failure) {
      const error = failure
      failure = null
      throw error
    }
    sent.push(note)
  }
  return {
    sent,
    failNext(error) {
      failure = error
    },
    passkeyAdded: (facts) => record({ note: 'passkeyAdded', ...facts }),
    passkeyRemoved: (facts) => record({ note: 'passkeyRemoved', ...facts }),
    googleConnected: (facts) => record({ note: 'googleConnected', ...facts }),
    googleDisconnected: (facts) => record({ note: 'googleDisconnected', ...facts }),
    passwordReset: (facts) => record({ note: 'passwordReset', ...facts }),
  }
}
