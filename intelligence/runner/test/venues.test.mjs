import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { parserFor } from '../lib/parsers.mjs'
import { areaMatcher, keepItem } from '../lib/scout.mjs'
import { contract } from './helpers.mjs'

// The big venues around town (coverage.md, rule 4): the Sylvee's calendar, on a trimmed copy of
// its real markup (test/pages/README.md).

const sylvee = contract.registry.sources.find((s) => s.id === 'the-sylvee')
const page = readFileSync(new URL('./pages/sylvee-calendar.html', import.meta.url), 'utf8')
const parse = (options = {}) => parserFor(sylvee)(page, { base: sylvee.canonicalUrl, ...options })

describe("the Sylvee's calendar", () => {
  it('is a valid, ranked source with its own parser, and Overture is not read', () => {
    assert.equal(sylvee.result, 'valid')
    assert.ok(Number.isInteger(sylvee.pilotRank))
    const overture = contract.registry.sources.find((s) => s.id === 'overture-center')
    assert.equal(overture.result, 'restricted')
    assert.equal(overture.pilotRank, null)
  })

  it('reads each show with its page, day, show time, presenter and the venue', () => {
    const [show] = parse().filter((s) => s.title === 'The Womack Sisters')
    assert.deepEqual(show, {
      ownId: '/event/the-womack-sisters/@2027-01-29',
      kind: 'event',
      title: 'The Womack Sisters',
      sourceText: 'Doors: 6:30 pm | Show: 8:00 pm',
      startsAt: '2027-01-29T20:00:00-06:00',
      endsAt: null,
      allDay: false,
      locationText: 'The Sylvee, 25 S. Livingston St., Madison',
      sourceStatus: 'scheduled',
      url: 'https://thesylvee.com/event/the-womack-sisters/',
      modified: null,
    })
  })

  it('keeps the supporting acts, so curate can tell who is playing', () => {
    const show = parse().find((s) => s.title === 'NEEDTOBREATHE')
    assert.match(show.sourceText, /with Conner Smith/)
  })

  it('keeps the presenter line and says when a show is sold out', () => {
    const chvrches = parse().find((s) => s.title === 'CHVRCHES')
    assert.match(
      chvrches.sourceText,
      /^FPC Live Presents\. Doors: 6:30 pm \| Show: 8:00 pm\. Sold out$/,
    )
  })

  it('leaves out shows already past and shows beyond the look-ahead', () => {
    const titles = (options) => parse(options).map((s) => s.title)
    assert.equal(titles().length, 4)
    // From New Year's Day, the New Year's Eve show is past
    assert.ok(!titles({ from: '2027-01-01' }).some((t) => /New Year/i.test(t)))
    // Thirty days from Christmas ends on Jan. 24: only the New Year's Eve show is inside
    assert.deepEqual(
      titles({ from: '2026-12-25', days: 30 }).map((t) => t.slice(0, 18)),
      ['Black & White New '],
    )
  })

  it('goes on to the model stages whatever it names: curate picks the standouts', () => {
    const shows = parse()
    assert.ok(shows.every((s) => keepItem(sylvee, s, areaMatcher(contract.area))))
  })
})
