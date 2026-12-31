import { AppLink } from './AppLink'
import { defineExample } from './example'

export const Default = defineExample({
  purpose: 'The unstyled link under buttons and links: to a page, with the progress bar',
  render: () => (
    <AppLink href="/showcase" className="font-medium text-primary-strong underline">
      Open the showcase
    </AppLink>
  ),
})

export const ToAPart = defineExample({
  purpose: 'An address with `#` is left to the browser, so keyboard focus moves to that part',
  render: () => (
    <AppLink href="#to-a-part" className="font-medium text-primary-strong underline">
      Skip to this part
    </AppLink>
  ),
})
