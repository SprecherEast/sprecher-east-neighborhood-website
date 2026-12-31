import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { defineExample } from './example'

export const Default = defineExample({
  purpose: 'The buttons of one decision: stacked on a phone, side by side from 640 px',
  render: () => (
    <ButtonRow>
      <Button>Save</Button>
      <Button variant="secondary">Not now</Button>
    </ButtonRow>
  ),
})

export const AtTheEnd = defineExample({
  purpose: 'Right-aligned from 640 px, as the buttons of a dialog are',
  render: () => (
    <ButtonRow align="end">
      <Button variant="ghost">Cancel</Button>
      <Button>Remove</Button>
    </ButtonRow>
  ),
})
