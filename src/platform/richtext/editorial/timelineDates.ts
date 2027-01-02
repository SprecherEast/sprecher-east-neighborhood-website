/*
 * The day a timeline's date label means (#2284). Editors type the label as readers should see it
 * ("Jan 12", "Jan 4–18, 2027", "Spring 2027"), so nothing else knows when a milestone comes. This
 * reads the common forms and says so when it can't: a label it can't read is never guessed at.
 */

/** Days as `YYYY-MM-DD`. */
export type LabelDays = {
  /** The day to look: the last day of a range, the first day of a month, a season or a year. */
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
/** A day of the month, never an hour ("Jan 12 – 6 PM", "Jan 12 – 10:30"). */
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:\\d|\\s*[ap]\\.?m\\b)'
const YEAR = '(20\\d{2})\\b'
const SPAN = '\\s*(?:[–—-]|\\bto\\b|\\bthrough\\b|\\band\\b|&)\\s*'

/** "Jan 12", "January 12th, 2027", "Jan 4–18, 2027", "January 2027" */
const MONTH_LABEL = new RegExp(
  `\\b${MONTH_NAME}(?:\\s+${DAY}(?:${SPAN}${DAY})?)?(?:,?\\s+${YEAR})?`,
  'gi',
)
const SEASON_LABEL = new RegExp(`\\b(spring|summer|fall|autumn|winter)\\s+${YEAR}`, 'i')
const YEAR_LABEL = new RegExp(`\\b${YEAR}`)
const OPEN_ENDED = /^(?:after|from|since|starting|beginning)\b/i

/** A day, from a month counted from zero; `null` for one the calendar doesn't have. */
function toDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month, day))
  return date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null
}

/** The last day of the month `months` after this one, counted from zero. */
const endOfMonth = (year: number, month: number, months = 0): string =>
  new Date(Date.UTC(year, month + months + 1, 0)).toISOString().slice(0, 10)

type MonthPart = { month: number; from: number | null; to: number | null; year: number | null }

const monthParts = (label: string): MonthPart[] =>
  [...label.matchAll(MONTH_LABEL)].map(([, name = '', from, to, year]) => ({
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
function daysOfMonths(parts: MonthPart[], openEnded: boolean, start: string): LabelDays | null {
  const first = parts[0]
  const last = parts[parts.length - 1]
  if (!first || !last) return null
  const lastYear =
    last.year ??
    (first.year === null
      ? firstYearFrom(last, start)
      : first.year + Number(last.month < first.month))
  if (last.from === null) {
    const opens = toDay(first.year ?? lastYear - Number(first.month > last.month), first.month, 1)
    return opens && { lookOn: opens, until: openEnded ? null : endOfMonth(lastYear, last.month) }
  }
  const day = toDay(lastYear, last.month, last.to ?? last.from)
  return day === null ? null : { lookOn: day, until: openEnded ? null : day }
}

/**
 * The days a label means, or `null` when it can't be read ("Not set", "Next Wednesday"). A label
 * with no year means the first such day on or after a month before `published` (the day its post
 * went up, `YYYY-MM-DD`).
 */
export function daysOfLabel(label: string, published: string): LabelDays | null {
  const text = label.trim()
  const openEnded = OPEN_ENDED.test(text)
  const parts = monthParts(text)
  if (parts.length > 0) {
    const start = new Date(Date.parse(published) - LOOK_BACK_DAYS * DAY_MS)
    return daysOfMonths(parts, openEnded, start.toISOString().slice(0, 10))
  }
  const season = SEASON_LABEL.exec(text)
  const opensIn = season ? (SEASONS[season[1]?.toLowerCase() ?? ''] ?? 0) : 0
  const months = season ? SEASON_MONTHS : 12
  const year = Number(season?.[2] ?? YEAR_LABEL.exec(text)?.[1])
  if (!year) return null
  const lookOn = new Date(Date.UTC(year, opensIn, 1)).toISOString().slice(0, 10)
  return { lookOn, until: openEnded ? null : endOfMonth(year, opensIn, months - 1) }
}
