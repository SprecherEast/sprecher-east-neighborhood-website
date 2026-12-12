import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { DateBadge } from './DateBadge'
import { BADGE_DAY, DateBadgeOnPictures } from './testing/dateBadgeFixtures'

const meta = {
  title: 'Status/DateBadge',
  component: DateBadge,
  tags: ['autodocs'],
  args: { date: BADGE_DAY },
  argTypes: {
    date: { description: 'The day the event is on, as Payload stores it' },
    size: { description: '`sm` beside a title (compact card), `lg` over a picture' },
    placement: {
      description:
        '`inline` in the flow, `picture` over a picture’s top-left corner, sized to the picture',
    },
  },
} satisfies Meta<typeof DateBadge>

export default meta
type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Large: Story = { args: { size: 'lg' } }

/** Over a picture wide enough for its card size, a narrower one, where it shrinks to stay in the empty corner, and one too small for it, where it isn't drawn (#1840) */
export const OverAPicture: Story = {
  args: { size: 'lg' },
  render: ({ date, size }) => <DateBadgeOnPictures date={date} size={size} />,
}
