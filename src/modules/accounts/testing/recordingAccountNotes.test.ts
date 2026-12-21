import { describeAccountNotes } from './accountNotesContract'
import { recordingAccountNotes } from './recordingAccountNotes'

// The double the use-case tests take holds to the adapter's contract (#2107, `refactor-to-ports`)
describeAccountNotes('the recording double', () => {
  const notes = recordingAccountNotes()
  return {
    notes,
    sentTo: () => notes.sent.map(({ to }) => to),
    failNext: (error) => notes.failNext(error),
  }
})
