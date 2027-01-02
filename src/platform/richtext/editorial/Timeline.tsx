import React from 'react'

import { SITE_TIMEZONE, siteDay } from '@/platform/lib/timezone'

import type { TimelineProps } from './timeline'
import { TimelineList } from './TimelineList.client'

/**
 * Milestones on a vertical line, oldest first (#507), following the MOJ and DWP timeline: the
 * date leads each entry beside its marker. Each mark (past, next up, later, or what the editor said)
 * is worked out from today in the site's time zone (`timelineMarks.ts`, #2291), on the server and again
 * in the browser, so a kept page never shows yesterday's. A mark shows three ways: the marker's shape,
 * the line to it (solid once its day has come, dashed ahead) and a labelled badge, so it reads without
 * colour. The markers and line are decoration; the list, dates, titles and badges carry the meaning
 * for screen readers.
 */
export function Timeline({ entries, className }: TimelineProps & { className?: string }) {
  if (entries.length === 0) return null
  return (
    <TimelineList
      entries={entries}
      builtOn={siteDay()}
      timeZone={SITE_TIMEZONE}
      className={className}
    />
  )
}
