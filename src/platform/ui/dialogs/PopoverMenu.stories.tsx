import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import React from 'react'

import { Button } from '../Button'
import { PopoverMenu, PopoverMenuItem } from './PopoverMenu.client'

const items = ['Governance', 'Guidelines'].map((name) => (
  <PopoverMenuItem key={name}>
    <Button variant="ghost" size="sm" className="w-full justify-start">
      {name}
    </Button>
  </PopoverMenuItem>
))

const meta = {
  title: 'Navigation/PopoverMenu',
  component: PopoverMenu,
  tags: ['autodocs'],
  args: {
    label: 'More steps',
    trigger: (
      <Button variant="ghost" size="sm">
        More
      </Button>
    ),
    children: items,
  },
  argTypes: {
    surface: {
      description:
        '`menu`: the header submenu panel; `list`: the same panel, which scrolls; `glass`: a rounded glass panel',
    },
    inPlace: { description: 'Renders the panel where it is placed, not at the end of the page' },
    trigger: { control: false },
    children: { control: false },
  },
} satisfies Meta<typeof PopoverMenu>

export default meta
type Story = StoryObj<typeof meta>

export const Menu: Story = {}
export const List: Story = { args: { surface: 'list' } }

export const Glass: Story = { args: { surface: 'glass', inPlace: true } }
