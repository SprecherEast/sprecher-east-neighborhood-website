import { X } from 'lucide-react'
import type { ReactNode } from 'react'

import type { RichTextValue } from '@/platform/lib'
import type { ChartSpec } from '@/platform/lib/chart/spec'
import { heading, p, root } from '@/platform/lib/lexicalNodes'
import { RichText } from '@/platform/richtext/RichText'
import { Alert } from '@/platform/ui/Alert'
import { Badge, BadgeList } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'
import { Card, CardBody, CardMeta, CardTitle } from '@/platform/ui/Card'
import { Chart } from '@/platform/ui/chart/Chart'
import { DetailLayout } from '@/platform/ui/DetailLayout'
import { Disclosure } from '@/platform/ui/Disclosure'
import { EmptyState } from '@/platform/ui/EmptyState'
import { Link } from '@/platform/ui/Link'
import { MapEmbed } from '@/platform/ui/MapEmbed.client'
import { Media } from '@/platform/ui/Media'
import { NavMenu } from '@/platform/ui/NavMenu.client'
import { OnThisPage } from '@/platform/ui/OnThisPage.client'
import { PageHeader } from '@/platform/ui/PageHeader'
import { RelatedLinks } from '@/platform/ui/RelatedLinks'
import { Section } from '@/platform/ui/Section'
import { Tabs } from '@/platform/ui/Tabs.client'
import { Text } from '@/platform/ui/Text'

import { FieldSample, FormSample, LoadMoreSample, ToastSample } from './clientSamples.client'
import park from './park.svg'
import type { MainName } from './shortList'

/** A tall component drawn a little smaller, so its layout shows whole in the small box */
const smaller = (sample: ReactNode) => <div className="w-[125%] shrink-0 scale-75">{sample}</div>

const PARK_PICTURE = (
  <span className="relative block aspect-video w-full overflow-hidden rounded-lg">
    <Media src={park} alt="Drawing of a park with a path and two trees" fill />
  </span>
)

const VISITS: ChartSpec = {
  kind: 'bar',
  orientation: 'horizontal',
  title: 'Made-up walks',
  summary: 'A sample with made-up numbers.',
  unit: 'count',
  data: [
    { key: 'spring', label: 'Spring', value: 8 },
    { key: 'summer', label: 'Summer', value: 14 },
  ],
}

const ARTICLE = root([
  heading('h3', 'What to bring'),
  p('Sturdy shoes, a water bottle and a hat.'),
]) as unknown as RichTextValue

const TAB_ITEMS = ['City', 'County', 'School'].map((label) => ({
  value: label,
  anchor: `sample-${label}`,
  trigger: label,
  heading: label,
  panel: <Text variant="small">The {label} share.</Text>,
}))

/** A small, real use of each main component; `Record` fails the type-check until every one has its own */
export const SAMPLES: Record<MainName, ReactNode> = {
  Button: <Button>Sign up</Button>,
  Link: <Link href="#">See all events</Link>,
  Text: (
    <div>
      <Text variant="subsection" as="p">
        Fall park cleanup
      </Text>
      <Text variant="small">Gloves and bags are ready.</Text>
    </div>
  ),
  Badge: (
    <BadgeList>
      <Badge>Parks</Badge>
      <Badge variant="done">Done</Badge>
      <Badge variant="neutral">Later</Badge>
    </BadgeList>
  ),
  Card: (
    <Card padding="none" className="w-full">
      <CardBody>
        <CardTitle as="h4">Story time outdoors</CardTitle>
        <CardMeta>Saturday, 10 am</CardMeta>
      </CardBody>
    </Card>
  ),
  Form: <FormSample />,
  'Form field': <FieldSample />,
  'Page header': (
    <PageHeader
      variant="compact"
      title="Events"
      description="What is coming up nearby."
      className="mb-0"
    />
  ),
  Section: (
    <Section tone="brand" spacing="sm" className="w-full">
      <Text variant="subsection" as="p" className="text-center text-inherit">
        Join a neighbor
      </Text>
    </Section>
  ),
  'Two columns': smaller(
    // The page's own columns need a wide screen, so the sample sets narrower ones
    <DetailLayout
      className="grid grid-cols-[2fr_3fr] gap-6 max-lg:grid lg:grid-cols-[2fr_3fr] lg:gap-6 [&_aside]:mt-0 max-lg:[&_aside]:order-1"
      aside={
        <RelatedLinks
          title="Related"
          items={[
            { href: '#map', label: 'Park map' },
            { href: '#rules', label: 'Trail rules' },
          ]}
        />
      }
    >
      <Text variant="subsection" as="p">
        A walk in the park
      </Text>
      <Text variant="small">We meet at the shelter.</Text>
    </DetailLayout>,
  ),
  Accordion: (
    <Disclosure variant="card" summary="What should we bring?" className="w-full">
      <Text variant="small">Sturdy shoes and water.</Text>
    </Disclosure>
  ),
  Menu: (
    <NavMenu
      label="About"
      items={[
        { href: '#meet', label: 'Where we meet' },
        { href: '#bring', label: 'What to bring' },
      ]}
    />
  ),
  Tabs: (
    <div className="w-full">
      <Tabs label="Budget views" defaultValue="City" items={TAB_ITEMS} />
    </div>
  ),
  'Table of contents': smaller(
    <OnThisPage
      sections={[
        { id: 'sample-meet', text: 'Where we meet', level: 2 },
        { id: 'sample-bring', text: 'What to bring', level: 2 },
        { id: 'sample-home', text: 'Getting home', level: 2 },
      ]}
    />,
  ),
  'Load more': <LoadMoreSample />,
  Alert: (
    <Alert tone="info" live={false}>
      We&apos;ll post the new date here.
    </Alert>
  ),
  Toast: <ToastSample />,
  // The real one opens over the whole screen and holds the page still, so its panel is drawn here
  Dialog: (
    <div className="flex h-full w-full items-center bg-scrim/60 p-4">
      <Card padding="none" className="w-full rounded-2xl shadow-lg">
        <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-2">
          <Text variant="subsection" as="p">
            House rules
          </Text>
          <X aria-hidden="true" className="size-4" />
        </div>
        <Text variant="small" className="px-4 py-2">
          Be kind and keep it local.
        </Text>
      </Card>
    </div>
  ),
  'Empty state': (
    <EmptyState variant="plain" title="No events yet" description="Check back soon." />
  ),
  Image: <div className="w-44">{PARK_PICTURE}</div>,
  Map: (
    // The live map loads only when it is opened, which a still sample never is
    <div className="w-48 shrink-0 scale-[.65]">
      <MapEmbed
        embedUrl="https://www.google.com/maps/embed?pb=sample"
        title="Map of the park"
        actionLabel="View the map"
        preview={PARK_PICTURE}
      />
    </div>
  ),
  Chart: (
    <Chart
      className="w-full"
      spec={VISITS}
      zoom={false}
      heading="screen-reader"
      numbers="screen-reader"
    />
  ),
  'Rich text': <RichText data={ARTICLE} enableGutter={false} />,
}
