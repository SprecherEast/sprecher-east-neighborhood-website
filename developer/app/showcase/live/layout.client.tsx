'use client'

import { Clock, MapPin } from 'lucide-react'

import { Card, CardBody, CardMedia, CardTitle } from '@/platform/ui/Card'
import { DateBadge } from '@/platform/ui/DateBadge'
import { DetailLayout } from '@/platform/ui/DetailLayout'
import { Disclosure } from '@/platform/ui/Disclosure'
import { Media } from '@/platform/ui/Media'
import { MetaList } from '@/platform/ui/MetaList'
import { PageHeader } from '@/platform/ui/PageHeader'
import { RelatedLinks } from '@/platform/ui/RelatedLinks'
import { Section } from '@/platform/ui/Section'
import { Text } from '@/platform/ui/Text'

import grooveAndGlide from '../pictures/groove-and-glide.jpg'
import { groupId } from '../shortList'
import { Playground } from './Playground.client'

const HERE = `#${groupId('Page layout')}`

export function LiveCard() {
  return (
    <Playground
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'elevated',
          options: {
            elevated: 'Raised',
            outline: 'Outline',
            muted: 'Quiet',
            tinted: 'Tinted',
            accent: 'Accent',
          },
        },
        badge: {
          kind: 'choice',
          label: 'Date size',
          start: 'lg',
          options: { sm: 'Small', lg: 'Large' },
        },
        picture: { kind: 'switch', label: 'Picture', start: true },
        details: { kind: 'switch', label: 'Details', start: true },
      }}
    >
      {({ look, badge, picture, details }) => (
        <Card as="article" variant={look} padding="none" className="w-full max-w-sm">
          {picture && (
            <CardMedia className="@container">
              <Media
                src={grooveAndGlide}
                alt="Drawing of the Door Creek Park shelter on a winter evening"
                fill
                imgClassName="h-full w-full origin-top-left object-cover"
              />
              <DateBadge date="2027-01-22T12:00:00.000Z" size={badge} placement="picture" />
            </CardMedia>
          )}
          <CardBody>
            <CardTitle as="h3" className="mb-2">
              Groove &amp; Glide at Door Creek Park, Jan 22
            </CardTitle>
            {details && (
              <MetaList
                className="gap-1.5 text-sm text-muted-foreground"
                items={[
                  { icon: <Clock />, value: '6:00 PM – 8:00 PM' },
                  { icon: <MapPin />, value: 'Door Creek Park' },
                ]}
              />
            )}
          </CardBody>
        </Card>
      )}
    </Playground>
  )
}

export function LivePageHeader() {
  return (
    <Playground
      still
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'list',
          options: { list: 'List page', compact: 'Form page' },
        },
        eyebrow: { kind: 'switch', label: 'Line above', start: true },
        description: { kind: 'switch', label: 'Description', start: true },
        back: { kind: 'switch', label: 'Way back', start: false },
      }}
    >
      {({ look, eyebrow, description, back }) => {
        const text =
          description &&
          'Join your neighbors at upcoming events in and around the Sprecher East neighborhood.'
        // The form page's header has no line above it and no way back, so those two do nothing there
        return look === 'compact' ? (
          <PageHeader
            variant="compact"
            title="Community Events"
            description={text}
            className="mb-0"
          />
        ) : (
          <PageHeader
            eyebrow={eyebrow && 'Community Calendar'}
            title="Community Events"
            description={text}
            backLink={back ? { href: HERE, label: 'Back to all events' } : undefined}
            className="mb-0 md:mb-0"
          />
        )
      }}
    </Playground>
  )
}

export function LiveSection() {
  return (
    <Playground
      flush
      settings={{
        tone: {
          kind: 'choice',
          label: 'Background',
          start: 'brand',
          options: { brand: 'Main color', surface: 'Light', plain: 'None' },
        },
        space: {
          kind: 'choice',
          label: 'Space',
          start: 'sm',
          options: { sm: 'Small', md: 'Medium', lg: 'Large' },
        },
      }}
    >
      {({ tone, space }) => (
        <Section as="div" tone={tone} spacing={space} className="w-full">
          <div className="flex flex-col items-center gap-3 text-center">
            <Text variant="subsection" as="p" className="text-inherit">
              See something wrong or missing?
            </Text>
            <Text variant="small" className="text-inherit">
              Please tell us and we&apos;ll fix it.
            </Text>
          </div>
        </Section>
      )}
    </Playground>
  )
}

const EVENTS = ['Atmosphere at the Sylvee', 'Free MLK community dinner', 'Garver turns 120']

export function LiveColumns() {
  return (
    <Playground
      settings={{
        links: { kind: 'number', label: 'Side links', min: 1, max: 3, start: 2 },
        side: { kind: 'switch', label: 'Side', start: true },
      }}
    >
      {({ links, side }) => {
        const text = (
          <Text variant="small">
            City Parks hosts an evening of ice skating, music and games at Door Creek Park.
          </Text>
        )
        if (!side) return text
        return (
          // The page's own columns need a wide screen, so the sample sets narrower ones
          <DetailLayout
            className="grid w-full grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-0 max-lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-4 [&_a]:whitespace-normal [&_aside]:mt-0 [&_aside]:min-w-0 max-lg:[&_aside]:order-1"
            aside={
              <RelatedLinks
                title="More events"
                items={EVENTS.slice(0, links).map((label) => ({ href: HERE, label }))}
              />
            }
          >
            {text}
          </DetailLayout>
        )
      }}
    </Playground>
  )
}

export function LiveAccordion() {
  return (
    <Playground
      settings={{
        look: {
          kind: 'choice',
          label: 'Look',
          start: 'card',
          options: { card: 'Card', row: 'Row', listRow: 'Tinted row', link: 'Link' },
        },
        open: { kind: 'switch', label: 'Starts open', start: true },
      }}
    >
      {({ look, open }) => (
        <Disclosure
          key={`${look}-${open}`}
          variant={look}
          summary="Is this the same as the Meadowlands HOA?"
          className="w-full"
          defaultOpen={open}
        >
          <Text variant="small">No. Sprecher East is not a homeowners association.</Text>
        </Disclosure>
      )}
    </Playground>
  )
}
