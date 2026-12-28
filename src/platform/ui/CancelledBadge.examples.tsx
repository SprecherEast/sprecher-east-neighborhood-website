import { CancelledBadge } from './CancelledBadge'
import { defineExample, EXAMPLE_ROW } from './example'
import { Text } from './Text'

export const Default = defineExample({
  purpose: 'The word and an icon on a cancelled event, so colour is never the only sign',
  render: () => <CancelledBadge />,
})

export const BesideATitle = defineExample({
  purpose: 'Read together with the title of the event it marks',
  render: () => (
    <div className={EXAMPLE_ROW}>
      <Text variant="subsection" as="p">
        Park cleanup morning
      </Text>
      <CancelledBadge />
    </div>
  ),
})
