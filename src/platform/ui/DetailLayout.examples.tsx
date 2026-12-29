import type { ComponentProps, ReactNode } from 'react'

import { DetailLayout } from './DetailLayout'
import { defineExample } from './example'
import { OnThisPage } from './OnThisPage.client'
import { RelatedLinks } from './RelatedLinks'
import { Text } from './Text'

const PARTS = ['Where we meet', 'What to bring', 'Getting home']

type Sections = ComponentProps<typeof OnThisPage>['sections']

/** The article's sections, with ids of their own in each example */
const sectionsOf = (id: string): Sections =>
  PARTS.map((text, index) => ({ id: `${id}-${index}`, text, level: 2 }))

function Article({ id }: { id: string }) {
  return (
    <div className="flex flex-col gap-4">
      {sectionsOf(id).map((section) => (
        <div key={section.id} id={section.id} className="scroll-mt-[var(--anchor-offset)]">
          <Text variant="label" as="h3">
            {section.text}
          </Text>
          <Text variant="small">A few words about this part of the walk.</Text>
        </div>
      ))}
    </div>
  )
}

function Related({ id }: { id: string }) {
  return (
    <RelatedLinks
      title="Parts of this page"
      items={[{ href: `#${id}-1`, label: 'What to bring' }]}
    />
  )
}

function Page({ id, aside, toc }: { id: string; aside: ReactNode; toc?: ReactNode }) {
  return (
    // Wide enough for the rail and the text side by side: a narrow box shows it smaller, not squeezed
    <div className="w-full lg:min-w-2xl">
      <DetailLayout aside={aside} toc={toc}>
        <Article id={id} />
      </DetailLayout>
    </div>
  )
}

export const RelatedInTheRail = defineExample({
  purpose: 'Text with related links: beside it on a wide screen, under it on a phone',
  render: () => <Page id="rail" aside={<Related id="rail" />} />,
})

export const WithAPageMenu = defineExample({
  purpose: 'The page menu leads the rail on a wide screen and is a bar above the text on a phone',
  render: () => (
    <Page
      id="menu"
      aside={<Related id="menu" />}
      toc={<OnThisPage sections={sectionsOf('menu')} />}
    />
  ),
})

export const TextOnly = defineExample({
  purpose: 'With no menu and nothing related, the text takes the whole width',
  render: () => <Page id="alone" aside={null} />,
})
