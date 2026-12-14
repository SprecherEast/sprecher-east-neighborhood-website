import type { AddressedEmail, EmailSender } from '../emailSender'

/** An email sender for tests: it records each email instead of sending it, and can fail once. */
export type RecordingEmailSender = EmailSender & {
  /** The emails sent so far, in order. */
  readonly sent: AddressedEmail[]
  /** Makes the next send reject with `error`, without recording it. */
  failNext(error: Error): void
}

export function recordingEmailSender(): RecordingEmailSender {
  const sent: AddressedEmail[] = []
  let failure: Error | null = null
  return {
    sent,
    failNext(error) {
      failure = error
    },
    async send(email) {
      if (failure) {
        const error = failure
        failure = null
        throw error
      }
      sent.push(email)
    },
  }
}
