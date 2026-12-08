import { load } from 'cheerio'

import { collapse, toSourceText } from './text.mjs'
import { addDays, parseClock, zonedIso } from './time.mjs'

// Parsers for the big venues around town (coverage.md, rule 4: a few standout shows a month,
// marked as around town). Like html.mjs, each reads the page's own list markup and answers raw
// items in the feed parsers' shape; a page whose markup changes yields no items, never guessed
// ones. Shows before today (`from`) or past the source's look-ahead (`days`) are left out, so the
// long run of far-off bookings never costs a model call.

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/** "January 29, 2027" as year, month and day; else null. */
function dayOf(text) {
  const match = /^([a-z]+)\s+(\d{1,2}),\s*(\d{4})$/i.exec(collapse(text))
  const month = match ? MONTHS.indexOf(match[1].toLowerCase()) + 1 : 0
  return month ? { year: +match[3], month, day: +match[2] } : null
}

const pad = (n) => String(n).padStart(2, '0')

/** "Doors: 6:30 pm | Show: 8:00 pm": the show's time, else the only time given. */
function showClock(text) {
  const show = /show:\s*(\d{1,2}(?::\d{2})?\s*[ap]m)/i.exec(text)
  if (show) return parseClock(show[1])
  const times = [...String(text).matchAll(/(\d{1,2}(?::\d{2})?\s*[ap]m)/gi)]
  return times.length === 1 ? parseClock(times[0][1]) : null
}

/**
 * The Sylvee's calendar (thesylvee.com/calendar/): each show is an `article.event-card` with an
 * optional presenter line, a title link to the show's own page, any supporting acts, a date ("January 29, 2027"),
 * sometimes doors and show times, and a ticket button whose text says "Sold Out" or a
 * cancellation. A show's identity is its page and its day.
 */
export function parseSylveeCalendar(body, { base, from, days }) {
  const $ = load(body)
  const last = from && Number.isInteger(days) ? addDays(from, days) : null
  return $('article.event-card')
    .toArray()
    .map((el) => {
      const card = $(el)
      const link = card.find('.event-title a').first()
      const href = link.attr('href')
      let url = null
      try {
        url = href ? new URL(href, base).href : null
      } catch {
        url = null
      }
      const date = dayOf(card.find('.event-date').text())
      if (!url || !date) return null
      const iso = `${date.year}-${pad(date.month)}-${pad(date.day)}`
      const times = collapse(card.find('.event-times').text())
      const clock = showClock(times)
      const presenter = collapse(card.find('.event-presented-by').text())
      const support = collapse(card.find('.event-supporting-acts').text())
      const button = collapse(card.find('.event-link').text())
      const title = collapse(link.text()) || 'Show'
      const status = /cancel/i.test(`${title} ${button}`)
        ? 'cancelled'
        : /postpon|reschedul/i.test(`${title} ${button}`)
          ? 'rescheduled'
          : 'scheduled'
      return {
        ownId: `${new URL(url).pathname}@${iso}`,
        kind: 'event',
        title,
        sourceText: toSourceText(
          [
            presenter,
            support,
            times || 'The listing gives no time',
            /sold out/i.test(button) ? 'Sold out' : null,
          ]
            .filter(Boolean)
            .join('. '),
        ),
        startsAt: clock ? zonedIso({ ...date, ...clock }) : null,
        endsAt: null,
        allDay: clock ? false : null,
        locationText: 'The Sylvee, 25 S. Livingston St., Madison',
        sourceStatus: status,
        url,
        modified: null,
      }
    })
    .filter((item) => {
      if (!item) return false
      const day = item.ownId.slice(-10)
      return !(from && day < from) && !(last && day > last)
    })
}
