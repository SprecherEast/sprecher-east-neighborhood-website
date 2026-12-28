'use client'

import { useState } from 'react'

import { Button } from './Button'
import { Dialog } from './Dialog.client'
import { defineExample } from './example'
import { Text } from './Text'

/** The dialog is closed until its button is pressed; focus returns to the button after. */
function HouseRules({ placement }: { placement: 'sheet' | 'center' }) {
  const [shown, setShown] = useState(false)
  return (
    <Dialog
      open={shown}
      onOpenChange={setShown}
      title="House rules"
      placement={placement}
      trigger={<Button variant="secondary">Read the house rules</Button>}
    >
      <Text variant="small" className="p-6">
        Be kind, keep it local and leave private people out of it.
      </Text>
    </Dialog>
  )
}

export const Default = defineExample({
  purpose: 'A panel over the dimmed page, for reading one thing',
  render: () => <HouseRules placement="center" />,
})

export const FullScreen = defineExample({
  purpose: 'Fills the screen, as the menu does on a phone',
  render: () => <HouseRules placement="sheet" />,
})
