import {
  ArrowRight,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleX,
  Clock,
  Landmark,
} from 'lucide-react'
import React from 'react'

import { CERTAINTIES } from '@/platform/lib/certainty'
import { Badge, BadgeList } from '@/platform/ui/Badge'
import { CertaintyBadge } from '@/platform/ui/CertaintyBadge'
import { DateBadge } from '@/platform/ui/DateBadge'

import { GalleryEntry, GalleryVariant } from './GalleryEntry'
import { PressableBadgeDemo } from './PressableBadgeDemo.client'

/** A picture's box at two widths: a card's, and a narrower one where the badge keeps its share */
const PICTURE_BOX =
  'relative @container aspect-video rounded-xl border border-border bg-gradient-to-br from-primary/10 to-surface'

/** Every variant and size of the badge, and the badges built on it */
export function BadgeGallery() {
  return (
    <GalleryEntry name="Badge">
      <GalleryVariant label="category">
        <BadgeList>
          <Badge>Parks</Badge>
          <Badge variant="category">Community meeting</Badge>
        </BadgeList>
      </GalleryVariant>
      <GalleryVariant label="CertaintyBadge: confirmed, estimate, unknown (key facts, chart captions)">
        <BadgeList>
          {CERTAINTIES.map((certainty) => (
            <CertaintyBadge key={certainty} certainty={certainty} />
          ))}
        </BadgeList>
      </GalleryVariant>
      <GalleryVariant label="CertaintyBadge with onPress: a button that says why (#1417)">
        <PressableBadgeDemo />
      </GalleryVariant>
      <GalleryVariant label="size md, with open and done (a state mark on the plan, #952)">
        <BadgeList>
          <Badge variant="open" size="md">
            <CircleDot aria-hidden="true" />
            Open
          </Badge>
          <Badge variant="done" size="md">
            <CircleCheck aria-hidden="true" />
            Done
          </Badge>
          <Badge variant="outline">frontend</Badge>
        </BadgeList>
      </GalleryVariant>
      <GalleryVariant label="status (a cancelled event, #122)">
        <Badge variant="status">
          <CircleX aria-hidden="true" />
          Cancelled
        </Badge>
      </GalleryVariant>
      <GalleryVariant label="official (an official meeting, #122)">
        <Badge variant="official">
          <Landmark aria-hidden="true" />
          Official meeting
        </Badge>
      </GalleryVariant>
      <GalleryVariant label="current, caution, neutral (a timeline step, #507)">
        <BadgeList>
          <Badge variant="current">
            <ArrowRight aria-hidden="true" />
            Next up
          </Badge>
          <Badge variant="caution">
            <CircleDashed aria-hidden="true" />
            Depends
          </Badge>
          <Badge variant="neutral">
            <Clock aria-hidden="true" />
            Later
          </Badge>
        </BadgeList>
      </GalleryVariant>
      <GalleryVariant label="DateBadge: beside a title (sm), and over a picture at a card's width and a narrower one (#1829)">
        <div className="flex flex-wrap items-start gap-6">
          <DateBadge date="2026-12-12T12:00:00.000Z" />
          <div className={`${PICTURE_BOX} w-[18.5625rem]`}>
            <DateBadge date="2026-12-12T12:00:00.000Z" size="lg" placement="picture" />
          </div>
          <div className={`${PICTURE_BOX} w-52`}>
            <DateBadge date="2026-12-12T12:00:00.000Z" size="lg" placement="picture" />
          </div>
        </div>
      </GalleryVariant>
    </GalleryEntry>
  )
}
