import { ArrowRight, Calendar, ExternalLink } from 'lucide-react'

import { defineExample, EXAMPLE_ROW } from './example'
import { Link, type LinkProps } from './Link'
import { Text } from './Text'

type Variant = NonNullable<LinkProps['variant']>

// A `Record` over the variants: one added to `Link` fails the type-check until it is listed
const VARIANTS: Record<Variant, string> = {
  inline: 'In running text',
  nav: 'Menu item',
  muted: 'Footer link',
  caption: 'Photo credit',
  crumb: 'Events',
  action: 'Back to all events',
  section: 'On this page',
}

export const Default = defineExample({
  purpose: 'A link in running text, underlined so it reads as a link',
  render: () => (
    <Text variant="small">
      Plans change, so <Link href="#default">check the calendar</Link> before you head out.
    </Text>
  ),
})

export const Looks = defineExample({
  purpose: 'Every look, each made for one place on the site',
  render: () => (
    <div className={EXAMPLE_ROW}>
      {(Object.keys(VARIANTS) as Variant[]).map((variant) => (
        <Link key={variant} variant={variant} href="#looks">
          {VARIANTS[variant]}
        </Link>
      ))}
    </div>
  ),
})

export const CurrentPage = defineExample({
  purpose: 'The page being shown: it gets the active look and screen readers hear "current page"',
  render: () => (
    <div className={EXAMPLE_ROW}>
      <Link variant="nav" size="sm" href="#current-page" current>
        Events
      </Link>
      <Link variant="nav" size="sm" href="#current-page">
        News
      </Link>
    </div>
  ),
})

export const WithIcon = defineExample({
  purpose: 'An icon before or after the words',
  render: () => (
    <div className={EXAMPLE_ROW}>
      <Link variant="action" href="#with-icon" icon={<Calendar aria-hidden="true" />}>
        See the calendar
      </Link>
      <Link
        variant="action"
        href="#with-icon"
        icon={<ArrowRight aria-hidden="true" />}
        iconPosition="end"
      >
        Read the plan
      </Link>
    </div>
  ),
})

export const IconOnly = defineExample({
  purpose: 'Only the icon shows; the words stay for screen readers',
  render: () => (
    <Link variant="nav" href="#icon-only" icon={<Calendar aria-hidden="true" />} iconOnly>
      Calendar
    </Link>
  ),
})

export const ExternalSite = defineExample({
  purpose: 'A link to another site opens in a new tab and says so to screen readers',
  render: () => (
    <Link
      variant="action"
      href="https://example.com"
      external
      icon={<ExternalLink aria-hidden="true" />}
      iconPosition="end"
    >
      Visit the city website
    </Link>
  ),
})
