import type { Meta, StoryObj } from '@storybook/nextjs-vite'

import { LogoLink } from './Logo'

const meta = {
  title: 'Actions/Logo',
  component: LogoLink,
  tags: ['autodocs'],
} satisfies Meta<typeof LogoLink>

export default meta
type Story = StoryObj<typeof meta>

export const Header: Story = {}

export const Footer: Story = { args: { logoClassName: 'text-2xl' } }
