import React from 'react'

import { DateBadge, type DateBadgeProps } from '../DateBadge'

/** A day for the badge's story and its gallery entry */
export const BADGE_DAY = '2026-12-12T00:00:00.000Z'

const PICTURE_BOX = '@container relative aspect-video rounded-xl border border-border bg-surface'

/**
 * The badge over three empty pictures, for its story and its gallery entry (#1829, #1840, #1842):
 * one wide enough for its full card size (from about 434px), a narrower one, where it shrinks to
 * stay in the empty corner, and one narrower than 20rem, too small for its month to be read, where
 * it isn't drawn.
 */
export function DateBadgeOnPictures(props: Omit<DateBadgeProps, 'placement'>) {
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className={`${PICTURE_BOX} w-112`}>
        <DateBadge {...props} placement="picture" />
      </div>
      <div className={`${PICTURE_BOX} w-88`}>
        <DateBadge {...props} placement="picture" />
      </div>
      <div className={`${PICTURE_BOX} w-52`}>
        <DateBadge {...props} placement="picture" />
      </div>
    </div>
  )
}
