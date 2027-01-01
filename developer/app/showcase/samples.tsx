import type { ReactNode } from 'react'

import type { RichTextValue } from '@/platform/lib'
import { p, root } from '@/platform/lib/lexicalNodes'
import { RichText } from '@/platform/richtext/RichText'
import { MapEmbed } from '@/platform/ui/MapEmbed.client'
import { Media } from '@/platform/ui/Media'

import { LiveBadge, LiveButton, LiveLink, LiveText } from './live/actions.client'
import { LiveField, LiveForm } from './live/forms.client'
import { BackdropHeader, BandHeader, PhotoHeader } from './live/headers.client'
import {
  LiveAccordion,
  LiveCard,
  LiveColumns,
  LivePageHeader,
  LiveSection,
} from './live/layout.client'
import { LiveAlert, LiveDialog, LiveEmptyState, LiveToast } from './live/messages.client'
import { LiveContents, LiveLoadMore, LiveMenu, LiveTabs } from './live/navigation.client'
import { LiveChart, LiveImage } from './live/pictures.client'
import map from './pictures/sprecher-east-map.jpg'
import type { MainName } from './shortList'

const ARTICLE = root([
  p(
    'City Parks brings Groove & Glide to Door Creek Park on Friday, January 22, from 6 to 8 p.m.: ice skating under the lights, with music and games.',
  ),
]) as unknown as RichTextValue

/** A component with nothing to change here: `inert` takes it out of the tab and reading order */
function Still({ children }: { children: ReactNode }) {
  return (
    <div
      inert
      data-sample
      className="flex grow items-center justify-center overflow-hidden border-b border-border bg-background p-3"
    >
      {children}
    </div>
  )
}

/**
 * Each main component as the site uses it. The words are the site's own where a page has them; a few,
 * such as a hint or a badge, are made up to show a look no page has yet.
 */
export const SAMPLES: Record<MainName, ReactNode> = {
  Button: <LiveButton />,
  Link: <LiveLink />,
  Text: <LiveText />,
  Badge: <LiveBadge />,
  Card: <LiveCard />,
  Form: <LiveForm />,
  'Form field': <LiveField />,
  'Page header': <LivePageHeader />,
  Section: <LiveSection />,
  'Two columns': <LiveColumns />,
  Accordion: <LiveAccordion />,
  Menu: <LiveMenu />,
  Tabs: <LiveTabs />,
  'Table of contents': <LiveContents />,
  'Load more': <LiveLoadMore />,
  Alert: <LiveAlert />,
  Toast: <LiveToast />,
  Dialog: <LiveDialog />,
  'Empty state': <LiveEmptyState />,
  Image: <LiveImage />,
  Map: (
    // The live map loads only when it is opened, which a still sample never is
    <Still>
      <div className="w-full">
        <MapEmbed
          embedUrl="https://www.google.com/maps/embed?pb=sample"
          title="Map of Sprecher East"
          actionLabel="View the larger map"
          preview={<Media src={map} alt="Map of Sprecher East" imgClassName="w-full" />}
        />
      </div>
    </Still>
  ),
  Chart: <LiveChart />,
  'Rich text': (
    <Still>
      <RichText data={ARTICLE} enableGutter={false} />
    </Still>
  ),
}

/** Headers put together from the main components, to show what they can already do */
export const HEADERS = [
  {
    name: 'Photo that fades',
    purpose: 'A title on a photo that fades into the page.',
    sample: <PhotoHeader />,
  },
  {
    name: 'Faded backdrop',
    purpose: 'A faint photo behind the top of a page.',
    sample: <BackdropHeader />,
  },
  {
    name: 'Title band',
    purpose: 'The title of a news post or an event, plain or over a photo.',
    sample: <BandHeader />,
  },
] as const

export type HeaderName = (typeof HEADERS)[number]['name']
