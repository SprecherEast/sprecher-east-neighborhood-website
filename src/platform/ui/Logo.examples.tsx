import { defineExample } from './example'
import { Logo, LogoLink } from './Logo'

export const Default = defineExample({
  purpose: 'The link to the home page, at the start of a header or a menu',
  render: () => <LogoLink />,
})

export const Large = defineExample({
  purpose: 'The name alone, larger, as the footer shows it',
  of: 'Logo',
  render: () => <Logo className="text-2xl" />,
})
