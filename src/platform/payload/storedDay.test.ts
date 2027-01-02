import { describe, expect, it } from 'vitest'

import { SITE_TIMEZONE } from '@/platform/lib/timezone'

import { toStoredDay } from './storedDay'

/* A day is stored so that staff in the neighborhood see that same day in the admin panel. */

describe('a day as the admin panel stores it', () => {
  it.each(['2027-02-15', '2027-07-01'])('shows %s as that day in the site’s time zone', (day) => {
    const shown = new Intl.DateTimeFormat('en-CA', { timeZone: SITE_TIMEZONE })
    expect(shown.format(new Date(toStoredDay(day)))).toBe(day)
  })
})
