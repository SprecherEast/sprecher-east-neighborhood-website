'use client'

import { ArrowRight, CalendarDays } from 'lucide-react'

import { Badge } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'
import { Link } from '@/platform/ui/Link'
import { Text } from '@/platform/ui/Text'

import { groupId } from '../shortList'
import { Playground } from './Playground.client'

export function LiveButton() {
  return (
    <Playground
      name="Button"
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'primary',
          options: {
            primary: 'Main',
            secondary: 'Outline',
            accent: 'Accent',
            'accent-outline': 'Accent 2',
            ghost: 'Plain',
          },
        },
        size: {
          kind: 'choice',
          label: 'Size',
          start: 'md',
          options: { sm: 'Small', md: 'Medium', lg: 'Large' },
        },
        loading: { kind: 'switch', label: 'Loading', start: false },
        off: { kind: 'switch', label: 'Turned off', start: false },
        wide: { kind: 'switch', label: 'Full width', start: false },
        // The spinner takes the icon's place. Last, so nothing moves when it hides
        icon: { kind: 'switch', label: 'Icon', start: true, when: { loading: [false] } },
      }}
    >
      {({ look, size, icon, loading, off, wide }) => (
        <Button
          variant={look}
          size={size}
          loading={loading}
          disabled={off}
          fullWidth={wide}
          iconStart={icon && <CalendarDays aria-hidden="true" />}
        >
          Upcoming Events
        </Button>
      )}
    </Playground>
  )
}

export function LiveLink() {
  return (
    <Playground
      name="Link"
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'action',
          options: {
            action: 'Next step',
            inline: 'In text',
            nav: 'Menu',
            muted: 'Footer',
            caption: 'Credit',
          },
        },
        icon: { kind: 'switch', label: 'Arrow', start: true },
      }}
    >
      {({ look, icon }) => (
        <Link
          href={`#${groupId('Actions and text')}`}
          variant={look}
          size="sm"
          icon={icon ? <ArrowRight /> : undefined}
          iconPosition="end"
        >
          Open in Google Maps
        </Link>
      )}
    </Playground>
  )
}

export function LiveText() {
  return (
    <Playground
      name="Text"
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'section',
          options: {
            section: 'Heading',
            subsection: 'Smaller',
            overline: 'Line above',
            label: 'Label',
            lead: 'Opening',
            figure: 'Figure',
            small: 'Small text',
          },
        },
        lines: {
          kind: 'number',
          label: 'Most lines',
          min: 1,
          max: 3,
          start: 3,
          when: { look: ['section', 'subsection', 'overline', 'label', 'lead', 'small'] },
        },
      }}
    >
      {({ look, lines }) => (
        // Narrow, so that every look fills three lines and the limit shows
        <Text variant={look} as="p" clamp={lines as 1 | 2 | 3} className="max-w-56">
          {look === 'figure'
            ? '$477.7M'
            : "Sprecher East is in Madison's District 16. Most of Door Creek Park is inside our boundary."}
        </Text>
      )}
    </Playground>
  )
}

const BADGE_WORDS = {
  category: 'City budget',
  official: 'Official meeting',
  current: 'Next step',
  open: 'Under way',
  done: 'Finished',
  caution: 'Estimate',
  status: 'Cancelled',
  neutral: 'Expected later',
  outline: 'Madison',
} as const

export function LiveBadge() {
  return (
    <Playground
      name="Badge"
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'open',
          options: {
            category: 'Topic',
            official: 'Official',
            current: 'Next',
            open: 'Under way',
            done: 'Finished',
            caution: 'Not sure',
            status: 'Cancelled',
            neutral: 'Later',
            outline: 'Outline',
          },
        },
        size: {
          kind: 'choice',
          label: 'Size',
          start: 'md',
          options: { xs: 'Tiny', sm: 'Small', md: 'Medium' },
        },
        icon: { kind: 'switch', label: 'Icon', start: true },
      }}
    >
      {({ look, size, icon }) => (
        <Badge variant={look} size={size}>
          {icon && <CalendarDays aria-hidden="true" />}
          {BADGE_WORDS[look]}
        </Badge>
      )}
    </Playground>
  )
}
