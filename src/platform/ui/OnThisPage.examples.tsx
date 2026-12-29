import type { ComponentProps } from 'react'

import { defineExample } from './example'
import { OnThisPage } from './OnThisPage.client'
import { Text } from './Text'

type Sections = ComponentProps<typeof OnThisPage>['sections']

/** The menu and the headings it lists. The padding takes the menu's full-width bleed on a phone. */
function Article({ sections }: { sections: Sections }) {
  return (
    <div className="w-full px-4 md:px-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:px-0">
      <OnThisPage sections={sections} />
      <div className="flex flex-col gap-4">
        {sections.map(({ id, text, level }) => (
          <div key={id} id={id} className="scroll-mt-[var(--anchor-offset)]">
            <Text variant="label" as={level === 2 ? 'h3' : 'h4'}>
              {text}
            </Text>
            <Text variant="small">A few words.</Text>
          </div>
        ))}
      </div>
    </div>
  )
}

export const Default = defineExample({
  purpose: 'A bar on a phone and a list from a wide screen, marking the section being read',
  render: () => (
    <Article
      sections={[
        { id: 'walk-meet', text: 'Where we meet', level: 2 },
        { id: 'walk-bring', text: 'What to bring', level: 2 },
        { id: 'walk-home', text: 'Getting home', level: 2 },
      ]}
    />
  ),
})

export const SubSections = defineExample({
  purpose: 'A smaller heading is set in from the one above it',
  render: () => (
    <Article
      sections={[
        { id: 'day-plan', text: 'The plan for the day', level: 2 },
        { id: 'day-morning', text: 'In the morning', level: 3 },
        { id: 'day-noon', text: 'At noon', level: 3 },
        { id: 'day-after', text: 'Afterward', level: 2 },
      ]}
    />
  ),
})

export const TooShortForAMenu = defineExample({
  purpose: 'With fewer than three sections there is no menu, only the article',
  render: () => (
    <Article
      sections={[
        { id: 'short-when', text: 'When it is', level: 2 },
        { id: 'short-where', text: 'Where it is', level: 2 },
      ]}
    />
  ),
})
