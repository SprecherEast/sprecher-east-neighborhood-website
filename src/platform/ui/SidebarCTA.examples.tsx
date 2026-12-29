import { defineExample } from './example'
import { SidebarCTA } from './SidebarCTA'
import { Text } from './Text'

export const Default = defineExample({
  purpose: 'A sidebar box with a heading, one line and one button',
  render: () => (
    <div className="flex max-w-xs flex-col gap-3">
      <SidebarCTA
        heading="Joining the cleanup?"
        description="See what to bring before you come."
        buttonLabel="See what to bring"
        buttonHref="#sidebar-bring-list"
      />
      <Text variant="small" id="sidebar-bring-list">
        What to bring: sturdy shoes, a water bottle and a hat.
      </Text>
    </div>
  ),
})

export const WithoutDescription = defineExample({
  purpose: 'The line is left out when the heading and button already say it',
  render: () => (
    <div className="flex max-w-xs flex-col gap-3">
      <SidebarCTA
        heading="First time helping?"
        buttonLabel="Read how it works"
        buttonHref="#sidebar-how-it-works"
      />
      <Text variant="small" id="sidebar-how-it-works">
        How it works: pick up gloves at the shelter, choose a path and bring the bags back.
      </Text>
    </div>
  ),
})
