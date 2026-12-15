import { defineExample } from './example'
import { PagePlaceholder } from './PagePlaceholder'

export const Default = defineExample({
  purpose: 'The shape a page shows while it loads; pick the page it stands for',
  settings: {
    layout: {
      kind: 'choice',
      options: ['form', 'list'],
      default: 'form',
      description:
        'A narrow form page (log in, account), or a header over a grid of cards (search)',
    },
  },
  render: ({ layout }) => <PagePlaceholder layout={layout} />,
})
