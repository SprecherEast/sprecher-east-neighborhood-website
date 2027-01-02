import type { Metadata } from 'next'

import { draftMode } from 'next/headers'
import { ArrowRight } from 'lucide-react'
import React from 'react'

import { isPastEvent } from '@/modules/events'
import { timelineDatesFrom } from '@/platform/lib/publishedTimeline'
import { startOfToday } from '@/platform/lib/timezone'
import { articleColumnClass } from '@/platform/richtext/articleColumn'
import { articleToc } from '@/platform/richtext/articleToc'
import { RichText } from '@/platform/richtext/RichText'
import { richTextBlocks } from '@/platform/richtext/richTextBlocks'
import { ArticlePage } from '@/platform/ui/ArticlePage'
import { DateBadge } from '@/platform/ui/DateBadge'
import { SidebarCTA } from '@/platform/ui/SidebarCTA'
import {
  eventByline,
  eventHeaderProps,
  eventHref,
  EventLocation,
  SidebarEvents,
  eventJsonLd,
  findUpcomingEvents,
  OfficialAgenda,
  getEventBySlug,
  listEventSlugs,
} from '@/modules/events/server'
import { Alert, Button } from '@/platform/ui'
import { LivePreviewListener } from '@/platform/payload/site/LivePreviewListener.client'
import { generateMeta } from '@/platform/seo/generateMeta'
import { Text } from '@/platform/ui/Text'

import { PayloadRedirects } from '../../redirects'

// A scheduled publish or unpublish runs outside a request, where Next can't refresh the cache, so
// the page also re-renders every 10 minutes (#141, decision 0011)
export const revalidate = 600

export async function generateStaticParams() {
  try {
    const events = await listEventSlugs()
    return events.map(({ slug }) => ({ slug }))
  } catch (error) {
    console.error('[events] generateStaticParams failed; falling back to []', error)
    return []
  }
}

type Args = {
  params: Promise<{ slug?: string }>
}

export default async function EventPage({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const { slug = '' } = await paramsPromise
  const decodedSlug = decodeURIComponent(slug)
  const url = eventHref(decodedSlug)
  const event = await getEventBySlug(decodedSlug)

  if (!event) return <PayloadRedirects url={url} />

  const upcomingEvents = await findUpcomingEvents({ excludeId: event.id })
  const hasImage = event.image !== null
  const past = isPastEvent(event.date, startOfToday())
  const textClassName = articleColumnClass(event.content)
  return (
    <ArticlePage
      className="pb-24"
      jsonLd={eventJsonLd(event)}
      redirects={<PayloadRedirects disableNotFound url={url} />}
      preview={draft ? <LivePreviewListener /> : null}
      image={event.image}
      // The date badge the card lays over the picture, kept on the page too (#1829)
      imageOverlay={<DateBadge date={event.date} size="lg" placement="picture" />}
      header={eventHeaderProps(event)}
      // No text width: what sits under the bar (the Location panel, the notices) runs the column's
      // full width, so the bar's groove does too
      byline={eventByline(event)}
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Community Events', href: '/events' },
        { label: event.title },
      ]}
      toc={articleToc(event.content)}
      aside={
        <>
          <SidebarEvents events={upcomingEvents} title="Upcoming Events" />
          <SidebarCTA heading="More events" buttonLabel="View All Events" buttonHref="/events" />
        </>
      }
    >
      {event.cancelled && (
        // Part of the page, read in its place, so not announced (#122)
        <Alert tone="error" live={false} className="mb-8">
          <p className="font-semibold">This event is cancelled.</p>
        </Alert>
      )}

      {past && !event.cancelled && (
        <Alert tone="info" live={false} className="mb-8">
          <p className="font-semibold">This event has passed.</p>
        </Alert>
      )}

      <OfficialAgenda event={event} />

      <EventLocation event={event} />

      {/* A cancelled or past event takes no registrations (#1012) */}
      {event.registrationUrl && !event.cancelled && !past && (
        <div className="mb-8">
          <Button href={event.registrationUrl} external iconEnd={<ArrowRight aria-hidden="true" />}>
            Register for This Event
          </Button>
        </div>
      )}

      {event.description && !hasImage && (
        <Text variant="lead" className="mb-8">
          {event.description}
        </Text>
      )}

      {event.content && (
        <RichText
          blocks={richTextBlocks}
          className={textClassName}
          data={event.content}
          published={timelineDatesFrom(event)}
          enableGutter={false}
          besideFloat={hasImage}
        />
      )}
    </ArticlePage>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = '' } = await paramsPromise
  const event = await getEventBySlug(decodeURIComponent(slug))

  const meta = await generateMeta({
    doc: event && { slug: event.slug, title: event.title, meta: event.meta },
  })
  if (!event) return meta

  return {
    ...meta,
    openGraph: {
      ...(meta.openGraph ?? {}),
      url: eventHref(event.slug),
    },
  }
}
