import React from 'react'

import { PagePlaceholder } from '@/platform/ui/PagePlaceholder'

import { GalleryEntry, GalleryVariant } from './GalleryEntry'

/** What a page built on each visit shows while it loads: both shapes (#1966) */
export function PagePlaceholderGallery() {
  return (
    <GalleryEntry
      name="PagePlaceholder"
      description="Muted blocks in a page's shape while it loads; still for a reader who asked for less motion."
    >
      {(['form', 'list'] as const).map((layout) => (
        <GalleryVariant key={layout} label={`layout ${layout}`} className="block">
          <PagePlaceholder layout={layout} />
        </GalleryVariant>
      ))}
    </GalleryEntry>
  )
}
