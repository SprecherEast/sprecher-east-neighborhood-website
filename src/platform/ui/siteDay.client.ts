'use client'

import { useSyncExternalStore } from 'react'

import { siteDay } from '@/platform/lib/timezone'

/*
 * Today on a page that may have been built on an earlier day (#2291). A public page is kept and rebuilt
 * only when someone asks for it, so the first visitor after midnight can get yesterday's copy.
 */

/** A page left open overnight is looked at again when its reader comes back to it */
const subscribe = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/**
 * The day it is now in `timeZone` (`YYYY-MM-DD`), whatever zone the visitor is in. React starts from
 * `builtOn`, the day the server wrote into the page, so the two agree, then takes the browser's. A
 * device whose clock runs behind never takes the page back before the day it was built.
 */
export function useSiteDay(builtOn: string, timeZone: string): string {
  const now = () => {
    const day = siteDay(new Date(), timeZone)
    return day > builtOn ? day : builtOn
  }
  return useSyncExternalStore(subscribe, now, () => builtOn)
}
