'use client'

import type { ImageRef } from '@/platform/lib'
import { Badge, BadgeList } from '@/platform/ui/Badge'
import { Button } from '@/platform/ui/Button'
import { GlassPanel } from '@/platform/ui/GlassPanel'
import { HERO_FADE_LENGTH } from '@/platform/ui/layoutSizes'
import { cn } from '@/platform/ui/cn'
import { Media } from '@/platform/ui/Media'
import { PageBackdrop } from '@/platform/ui/PageBackdrop'
import { PageHeader } from '@/platform/ui/PageHeader'

import neighborhood from '../pictures/neighborhood.jpg'
import prairiePath from '../pictures/prairie-path.jpg'
import { groupId } from '../shortList'
import { Playground } from './Playground.client'

const photo = (id: number, { src, width, height }: typeof neighborhood, alt: string): ImageRef => ({
  id,
  url: src,
  alt,
  width,
  height,
})

const PHOTOS = {
  neighborhood: photo(1, neighborhood, 'The neighborhood and its pond from the air'),
  path: photo(2, prairiePath, 'Sunset over a path through the prairie'),
}

const PHOTO_CHOICE = {
  kind: 'choice',
  label: 'Photo',
  start: 'neighborhood',
  options: { neighborhood: 'Homes', path: 'Prairie', none: 'None' },
} as const

const photoOf = (choice: keyof typeof PHOTO_CHOICE.options) =>
  choice === 'none' ? null : PHOTOS[choice]

/** The title over a whole photo that fades into the page, as Home's own header is put together */
export function PhotoHeader() {
  return (
    <Playground
      still
      flush
      settings={{
        picture: {
          ...PHOTO_CHOICE,
          options: { neighborhood: 'Homes', path: 'Prairie' },
        },
        fade: { kind: 'switch', label: 'Photo fades', start: true },
        panel: { kind: 'switch', label: 'Glass panel', start: true },
        buttons: { kind: 'switch', label: 'Buttons', start: true },
      }}
    >
      {({ picture, fade, panel, buttons }) => (
        <div className="relative isolate w-full">
          <div className="absolute inset-0 -z-10">
            <Media resource={PHOTOS[picture]} fill htmlElement={null} imgClassName="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-scrim/60 via-scrim/30 to-transparent" />
            {fade && (
              <div className={cn('absolute inset-x-0 bottom-0 hero-fade', HERO_FADE_LENGTH)} />
            )}
          </div>
          <div
            data-theme="dark"
            className="container flex min-h-96 flex-col justify-end gap-6 py-8"
          >
            <h1 className="max-w-2xl text-3xl leading-tight font-bold tracking-tight text-balance text-on-image text-shadow-photo sm:text-4xl lg:text-5xl">
              Your Sprecher East neighborhood guide
            </h1>
            <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
              {panel && (
                <GlassPanel className="max-w-2xl">
                  <p className="text-base leading-relaxed text-on-image/90 md:text-lg">
                    An unofficial neighborhood guide made by neighbors for neighbors.
                  </p>
                </GlassPanel>
              )}
              {buttons && (
                <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:ml-auto md:w-60 md:flex-col">
                  <Button size="lg">Upcoming Events</Button>
                  <Button size="lg" variant="accent">
                    Get Involved
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Playground>
  )
}

/** A faint photo behind the top of a page, washed into the theme's background at both ends */
export function BackdropHeader() {
  return (
    <Playground
      still
      flush
      settings={{
        picture: PHOTO_CHOICE,
        eyebrow: { kind: 'switch', label: 'Line above', start: true },
        description: { kind: 'switch', label: 'Description', start: true },
        back: { kind: 'switch', label: 'Way back', start: false },
      }}
    >
      {({ picture, eyebrow, description, back }) => (
        <div className="w-full">
          <PageBackdrop image={photoOf(picture)} firstScreen={false}>
            <PageHeader
              eyebrow={eyebrow && 'About us'}
              title="About Sprecher East"
              description={
                description && 'A friendly corner of Madison’s far east side, made of neighbors.'
              }
              backLink={back ? { href: `#${groupId('Headers')}`, label: 'Home' } : undefined}
              className="mb-0 py-16 md:mb-0 md:py-20"
            />
          </PageBackdrop>
        </div>
      )}
    </Playground>
  )
}

const TITLES = {
  short: 'Groove & Glide at Door Creek Park, Jan 22',
  long: 'Data center rules: how to weigh in before the Common Council votes in January',
}

/** The title band of a post or an event, plain or over a photo */
export function BandHeader() {
  return (
    <Playground
      still
      flush
      settings={{
        picture: PHOTO_CHOICE,
        topics: { kind: 'number', label: 'Topics', min: 1, max: 3, start: 1 },
        long: { kind: 'switch', label: 'Long title', start: false },
      }}
    >
      {({ picture, topics, long }) => {
        const image = photoOf(picture)
        return (
          // The band slides under the site's header, and there is none here
          <div className="w-full [--header-height:0px]">
            <PageHeader
              variant="band"
              title={long ? TITLES.long : TITLES.short}
              backdrop={{ phone: null, tablet: null, desktop: image }}
              eyebrow={
                <BadgeList plated={image !== null}>
                  {['Community', 'Parks', 'City events'].slice(0, topics).map((topic) => (
                    <Badge key={topic}>{topic}</Badge>
                  ))}
                </BadgeList>
              }
            />
          </div>
        )
      }}
    </Playground>
  )
}
