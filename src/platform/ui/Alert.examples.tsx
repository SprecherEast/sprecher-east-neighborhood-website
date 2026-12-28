import { Alert, type AlertTone } from './Alert'
import { defineExample } from './example'

// A `Record` over the tones: one added to `Alert` fails the type-check until it is listed
const MESSAGES: Record<AlertTone, string> = {
  info: "We're checking the new date and will post it here.",
  success: 'Thanks. Your note is in.',
  warning: 'Paths in the park can be icy after a freeze.',
  error: "That email doesn't look right. Check for a missing @ or a typo.",
}

export const Default = defineExample({
  purpose: 'A message that is part of the page, with a short heading',
  render: () => (
    <Alert tone="info" title="Date to come" live={false}>
      {MESSAGES.info}
    </Alert>
  ),
})

export const Tones = defineExample({
  purpose: 'Four tones, each with its own icon, so colour is never the only sign',
  render: () => (
    <div className="flex flex-col gap-3">
      {(Object.keys(MESSAGES) as AlertTone[]).map((tone) => (
        <Alert key={tone} tone={tone} live={false}>
          {MESSAGES[tone]}
        </Alert>
      ))}
    </div>
  ),
})
