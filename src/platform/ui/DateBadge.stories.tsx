import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { DateBadge } from './DateBadge'

const meta = {
  title: 'Status/DateBadge',
  component: DateBadge,
  tags: ['autodocs'],
  args: { date: '2026-12-12T00:00:00.000Z' },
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

/** Over a picture as wide as the narrowest card (297px), then over a narrower one, where it shrinks to keep its share */
export const OverAPicture: Story = {
  args: { size: 'lg', placement: 'picture' },
  render: (args) => (
    <div className="flex flex-wrap items-start gap-6">
      <div className="@container relative aspect-video w-[18.5625rem] rounded-xl border border-border bg-surface">
        <DateBadge {...args} />
      </div>
      <div className="@container relative aspect-video w-52 rounded-xl border border-border bg-surface">
        <DateBadge {...args} />
      </div>
    </div>
  ),
}
