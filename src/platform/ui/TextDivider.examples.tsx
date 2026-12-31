import { defineExample } from './example'
import { Text } from './Text'
import { TextDivider } from './TextDivider'

export const Default = defineExample({
  purpose: 'A few words between two choices, with a line on each side',
  render: () => (
    <div className="flex flex-col gap-3 text-center">
      <Text variant="small">Join us at the shelter.</Text>
      <TextDivider>Or</TextDivider>
      <Text variant="small">Tidy your own block when it suits you.</Text>
    </div>
  ),
})

export const LongerWords = defineExample({
  purpose: 'Longer words take more room, and the lines get shorter',
  settings: { words: { kind: 'text', default: 'Or find another way to help' } },
  render: ({ words }) => <TextDivider>{words}</TextDivider>,
})
