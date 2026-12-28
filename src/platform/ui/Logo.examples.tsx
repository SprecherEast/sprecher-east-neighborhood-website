import { defineExample } from './example'
import { Logo, LogoLink } from './Logo'

export const Default = defineExample({
  purpose: 'The link to the home page, at the start of a header or a menu',
  of: 'LogoLink',
  render: () => <LogoLink />,
})

export const NameAlone = defineExample({
  purpose: 'The name alone, for a place that is not a link',
  of: 'Logo',
  render: () => <Logo />,
})
