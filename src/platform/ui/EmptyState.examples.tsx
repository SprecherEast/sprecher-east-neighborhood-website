import { defineExample } from './example'
import { EmptyState, type EmptyStateProps } from './EmptyState'

type Variant = NonNullable<EmptyStateProps['variant']>

// A `Record` over the looks: one added to `EmptyState` fails the type-check until it has words
const WORDS: Record<Variant, { title: string; description: string }> = {
  boxed: {
    title: 'No events yet',
    description: 'New events show up here. Please check back soon.',
  },
  plain: {
    title: 'No matches',
    description: 'Try a shorter word, or clear the filter.',
  },
  page: {
    title: '404',
    description: "We couldn't find that page.",
  },
}

export const Default = defineExample({
  purpose: "What a list shows when there's nothing in it yet, and what to do",
  render: () => <EmptyState {...WORDS.boxed} />,
})

export const Looks = defineExample({
  purpose: "In a list's place, under a search, or filling a page of its own",
  settings: {
    variant: { kind: 'choice', options: ['boxed', 'plain', 'page'], default: 'plain' },
  },
  render: ({ variant }) => <EmptyState variant={variant} {...WORDS[variant]} />,
})
