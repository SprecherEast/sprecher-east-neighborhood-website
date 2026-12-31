import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { PagePlaceholder } from './PagePlaceholder'

const meta = {
  title: 'Status/PagePlaceholder',
  component: PagePlaceholder,
  tags: ['autodocs'],
  args: { layout: 'form' },
  argTypes: {
    layout: {
      description: 'The page it stands for while it loads: a narrow form, or a grid of cards',
    },
  },
} satisfies Meta<typeof PagePlaceholder>

export default meta
type Story = StoryObj<typeof meta>

export const Form: Story = {}

export const List: Story = { args: { layout: 'list' } }
