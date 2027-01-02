/*
 * The day a timeline's date label means (#2284). Editors type the label as readers should see it
 * ("Jan 12", "Jan 4–18, 2027", "Spring 2027"), so nothing else knows when a milestone comes. This
 * reads the common forms and says so when it can't: a label it can't read, or that holds a number it
 * can't place, is never guessed at.
 */

/** Days as `YYYY-MM-DD`. */
export type LabelDays = {
  /** The first day the label covers; the day to look for "After January". */
  opens: string
  /**
   * The day to look: the last day of a range, the first day of a month, a season or a year. "After
   * January" is looked at on its last day.
   */
  lookOn: string
  /** The last day the label covers; `null` when it has no end ("After Jan 12"). */
  until: string | null
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** The first month of each season, from zero, as Madison's year runs; each lasts three months. */
const SEASONS: Record<string, number> = { spring: 2, summer: 5, fall: 8, autumn: 8, winter: 11 }
const SEASON_MONTHS = 3

/** A post is often written after its first dates passed, so a label may mean a day a little before. */
const LOOK_BACK_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const MONTH_NAME =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|' +
  'sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?'
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?\\b'
const YEAR = '(20\\d{2})\\b'
const SPAN = '\\s*(?:[–—-]|\\bto\\b|\\bthrough\\b|\\band\\b|&)\\s*'

/** "Jan 12", "January 12th, 2027", "Jan 4–18, 2027", "January 2027" */
const MONTH_LABEL = new RegExp(
  `\\b${MONTH_NAME}(?:\\s+${DAY}(?:${SPAN}${DAY})?)?(?:,?\\s+${YEAR})?`,
  'gi',
)
const SEASON_LABEL = new RegExp(`\\b(spring|summer|fall|autumn|winter)\\s+${YEAR}`, 'i')
const YEAR_LABEL = new RegExp(`\\b${YEAR}`)
/** Words that leave a date without an end: "After Jan 12", "Jan 12 at the earliest", "Jan 12+". */
const NO_END =
  /^(?:after|since|not (?:before|until)|no (?:earlier|sooner) than|as early as|as of)\b|\b(?:onwards?|ongoing|earliest|further notice)\b|(?:\band|\bor|&)\s+(?:on|later|after|beyond)\b|\+$/i
/** Where a date stood, in a label whose dates are taken out. */
const TAKEN = '§'
const WEEKDAY = '(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\\b\\.?'
/** What may stand between such a word and its date: "after the", "from mid-", "since Monday,". */
const ITS_DATE = `\\s+(?:(?:the|on|early|mid|late)[\\s-]+)*(?:${WEEKDAY}[\\s,]*)?${TAKEN}`
/** The same words further on, right before the date: "Expected after Jan 12". */
const NO_END_BEFORE = new RegExp(
  `\\b(?:after|since|not (?:before|until)|no (?:earlier|sooner) than|as early as|as of)${ITS_DATE}`,
  'i',
)
/** What the label names is over before its milestone begins. */
const AFTER = new RegExp(`^after\\b|\\bafter${ITS_DATE}`, 'i')
/** An end that names no day: "Jan 12 until repaired", "Dec 31 – TBD"; not "Dec 24 until noon". */
const END_UNKNOWN = new RegExp(
  `${TAKEN}[\\s,]*(?:[–—-]\\s*(?:tb[acd]\\b|to be\\b|unknown\\b|present\\b|not (?:set|known)\\b|when(?:ever)?\\b|(?:the )?(?:end|rest) of\\b|\\?)|` +
    `(?:[–—-]\\s*)?\\b(?:to|until|till|through|thru)\\s+(?!.*${TAKEN})(?!(?:noon|midnight|clos(?:e|ing)|dusk|sunset)\\b)\\S)`,
  'i',
)
/** Words that name a start, so its end is unknown unless the label names a second day too. */
const A_START = new RegExp(
  '^(?:from|starts?|starting|begins?|beginning|opens|opening|(?:the )?week of)\\b|' +
    `\\b(?:from|starts?|starting|begins?|beginning|week of)${ITS_DATE}`,
  'i',
)

/** "6 PM", "10:30", "6–8 p.m.": an hour, never the day right after a month's name ("Jan 4–6 PM"). */
const MERIDIEM = '\\s*[ap]\\.?m\\b\\.?'
const HOURS = new RegExp(
  `(?<!${MONTH_NAME}\\s+)\\b(?:\\d{1,2}(?::\\d{2})?(?:${MERIDIEM})?${SPAN})?` +
    `\\d{1,2}(?::\\d{2}(?:${MERIDIEM})?|${MERIDIEM})`,
  'gi',
)
const SEASON = '\\b(?:spring|summer|fall|autumn|winter)\\b'
/** What a label can't hold beside its season or its year: a number, or another season. */
const ANOTHER_DATE = new RegExp(`\\d|${SEASON}`, 'i')
const OR_TO = '(?:[–—-]|&|\\b(?:to|through|thru|until|till|or|and)\\b)'
/** A season with no year that a date runs to or from ("Dec 2026 – Spring"), not "Winter market, Dec 6". */
const SEASON_AS_DATE = new RegExp(
  `${TAKEN}[\\s,]*${OR_TO}\\s*(?:(?:the|next|early|mid|late)[\\s-]+)*${SEASON}(?!\\s+(?!of\\b)[a-z])|` +
    `${SEASON}\\s*${OR_TO}\\s*${TAKEN}`,
  'i',
)

/** Two dates that are one range ("Mon, Jan 4 – Fri, Jan 8"), not two things ("Feb 9 (was Jan 5)"). */
const ONE_RANGE = new RegExp(
  `${TAKEN}[\\s,]*(?:${OR_TO}[\\s,]*)?` +
    `(?:(?:${WEEKDAY}|the|on|early|mid|late|ends?|ending|closes?|closing)[\\s,-]*)*${TAKEN}`,
  'i',
)

/** A day, from a month counted from zero; `null` for one the calendar doesn't have. */
function toDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month, day))
  return date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null
}

/** The last day of the month `months` after this one, counted from zero. */
const endOfMonth = (year: number, month: number, months = 0): string =>
  new Date(Date.UTC(year, month + months + 1, 0)).toISOString().slice(0, 10)

/** The days a label names, before the words around them are weighed. */
type Named = { opens: string; lookOn: string; ends: string }

type MonthPart = { month: number; from: number | null; to: number | null; year: number | null }

/** "may" and "march" in small letters are words, unless a day or a year follows. */
const isMonth = ([, name = '', from, , year]: RegExpMatchArray) =>
  Boolean(from ?? year) || !/^ma(?:y|rch)$/.test(name)

const monthParts = (label: string): MonthPart[] =>
  [...label.matchAll(MONTH_LABEL)].filter(isMonth).map(([, name = '', from, to, year]) => ({
    month: MONTHS.indexOf(name.slice(0, 3).toLowerCase()),
    from: from ? Number(from) : null,
    to: to ? Number(to) : null,
    year: year ? Number(year) : null,
  }))

/** The year of a part that names none: the first time it comes round on or after `start`. */
function firstYearFrom({ month, from, to }: MonthPart, start: string): number {
  const year = Number(start.slice(0, 4))
  const day = to ?? from
  const end = day === null ? endOfMonth(year, month) : toDay(year, month, day)
  return end !== null && end < start ? year + 1 : year
}

/** The days of a label that names a month: one part ("Jan 4–18") or two ("Dec 28 – Jan 3"). */
function daysOfMonths([first, last = first, ...more]: MonthPart[], start: string): Named | null {
  if (!first || !last || more.length > 0) return null
  const lastYear =
    last.year ??
    (first.year === null
      ? firstYearFrom(last, start)
      : first.year + Number(last.month < first.month))
  const firstYear = first.year ?? lastYear - Number(first.month > last.month)
  const opens = toDay(firstYear, first.month, first.from ?? 1)
  const ends =
    last.from === null
      ? endOfMonth(lastYear, last.month)
      : toDay(lastYear, last.month, last.to ?? last.from)
  // A day no calendar has, or a range that runs backwards, was misread
  if (opens === null || ends === null || ends < opens) return null
  return { opens, lookOn: last.from === null ? opens : ends, ends }
}

/** The days of a label that names a season or only a year. */
function daysOfYear(text: string): Named | null {
  const season = SEASON_LABEL.exec(text)
  const named = season ?? YEAR_LABEL.exec(text)
  if (!named || ANOTHER_DATE.test(text.replace(named[0], ''))) return null
  const year = Number(season ? season[2] : named[1])
  const opensIn = season ? (SEASONS[season[1]?.toLowerCase() ?? ''] ?? 0) : 0
  const opens = new Date(Date.UTC(year, opensIn, 1)).toISOString().slice(0, 10)
  const months = season ? SEASON_MONTHS : 12
  return { opens, lookOn: opens, ends: endOfMonth(year, opensIn, months - 1) }
}

/** The days of the dates a label holds; `null` when what is left beside them is another date. */
function daysNamed(text: string, parts: MonthPart[], published: string): Named | null {
  if (parts.length === 0) return daysOfYear(text)
  const words = text.replace(MONTH_LABEL, TAKEN)
  if (/\d/.test(words) || SEASON_AS_DATE.test(words)) return null
  if (parts.length > 1 && !ONE_RANGE.test(words)) return null
  const start = new Date(Date.parse(published) - LOOK_BACK_DAYS * DAY_MS)
  return daysOfMonths(parts, start.toISOString().slice(0, 10))
}

/** How a label's words leave its dates: with their end, without one, or waiting for it to pass. */
function endOf(text: string, parts: MonthPart[]): 'named' | 'open' | 'after' {
  const oneDay = parts.length < 2 && !parts[0]?.to
  const words = [MONTH_LABEL, SEASON_LABEL, YEAR_LABEL].reduce(
    (left, date) => left.replace(date, TAKEN),
    text,
  )
  if (AFTER.test(words)) return 'after'
  const open =
    NO_END.test(text) ||
    NO_END_BEFORE.test(words) ||
    END_UNKNOWN.test(words) ||
    (oneDay && A_START.test(words))
  return open ? 'open' : 'named'
}

/**
 * The days a label means, or `null` when it can't be read ("Not set", "Next Wednesday"). A label
 * with no year means the first such day on or after a month before `published` (the day its post
 * went up, `YYYY-MM-DD`). Nothing says when a milestone was added later, so one added to a post
 * that is months old needs its year.
 */
export function daysOfLabel(label: string, published: string): LabelDays | null {
  const text = label.replace(HOURS, '').trim()
  const parts = monthParts(text)
  const named = daysNamed(text, parts, published)
  if (!named) return null
  const { opens, lookOn, ends } = named
  const end = endOf(text, parts)
  if (end === 'after') return { opens: ends, lookOn: ends, until: null }
  return { opens, lookOn, until: end === 'named' ? ends : null }
}
