import { Disclosure } from './Disclosure'
import { defineExample } from './example'
import { Text } from './Text'

const STEPS = [
  'Meet at the park shelter.',
  'Pick up gloves and bags.',
  'Choose a stretch of the path.',
  'Walk it with a partner.',
  'Sort cans and bottles.',
  'Bring the bags back.',
  'Wash your hands.',
  'Stay for a chat.',
]

export const ScrollsIntoView = defineExample({
  purpose: 'Open it near the bottom of the screen and the page scrolls to show what opened',
  render: () => (
    <Disclosure variant="card" summary="How the morning goes">
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        {STEPS.map((step) => (
          <li key={step}>
            <Text variant="small">{step}</Text>
          </li>
        ))}
      </ol>
    </Disclosure>
  ),
})
