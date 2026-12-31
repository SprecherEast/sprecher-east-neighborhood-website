import { Alert } from './Alert'
import { Dismissible } from './Dismissible.client'
import { defineExample } from './example'

export const Default = defineExample({
  purpose: 'A notice a neighbor can close; it then stays closed in that browser',
  render: () => (
    <Dismissible id="showcase-default-notice">
      <Alert tone="info" live={false} className="pr-14">
        Times can change. Check before you head out.
      </Alert>
    </Dismissible>
  ),
})

export const WithEndTime = defineExample({
  purpose: 'Also leaves by itself at its `showUntil` time, even on an open page',
  render: () => (
    <Dismissible id="showcase-timed-notice" showUntil="2099-12-31T23:59:00-06:00">
      <Alert tone="warning" live={false} className="pr-14">
        Paths can be icy this week.
      </Alert>
    </Dismissible>
  ),
})
