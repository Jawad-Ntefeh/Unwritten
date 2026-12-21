/**
 * World time. The clock is an integer count of minutes since the start of
 * year 0 of the world's calendar. Hours and days are fixed; seasons and years
 * come from the world's calendar.
 */

export const MINUTES_PER_HOUR = 60
export const HOURS_PER_DAY = 24
export const MINUTES_PER_DAY = MINUTES_PER_HOUR * HOURS_PER_DAY

export interface Calendar {
  /** Days in each season. */
  daysPerSeason: number
  /** One name per season; their count is the number of seasons in a year. */
  seasonNames: string[]
  /** Name of the year count, e.g. "Year" or "AC". */
  yearLabel: string
}

export interface CalendarDate {
  year: number
  /** 0-based. */
  seasonIndex: number
  seasonName: string
  /** 1-based day within the season. */
  day: number
  hour: number
  minute: number
}

export function seasonsPerYear(cal: Calendar): number {
  return cal.seasonNames.length
}

export function minutesPerSeason(cal: Calendar): number {
  return cal.daysPerSeason * MINUTES_PER_DAY
}

export function minutesPerYear(cal: Calendar): number {
  return minutesPerSeason(cal) * seasonsPerYear(cal)
}

export function toCalendarDate(time: number, cal: Calendar): CalendarDate {
  const t = Math.floor(time)
  const perYear = minutesPerYear(cal)
  const perSeason = minutesPerSeason(cal)
  const year = Math.floor(t / perYear)
  let rest = t - year * perYear
  const seasonIndex = Math.floor(rest / perSeason)
  rest -= seasonIndex * perSeason
  const dayIndex = Math.floor(rest / MINUTES_PER_DAY)
  rest -= dayIndex * MINUTES_PER_DAY
  const hour = Math.floor(rest / MINUTES_PER_HOUR)
  const minute = rest - hour * MINUTES_PER_HOUR
  return {
    year,
    seasonIndex,
    seasonName: cal.seasonNames[seasonIndex] ?? `Season ${seasonIndex + 1}`,
    day: dayIndex + 1,
    hour,
    minute,
  }
}

export function fromCalendarDate(
  date: Pick<CalendarDate, 'year' | 'seasonIndex' | 'day' | 'hour' | 'minute'>,
  cal: Calendar,
): number {
  return (
    date.year * minutesPerYear(cal) +
    date.seasonIndex * minutesPerSeason(cal) +
    (date.day - 1) * MINUTES_PER_DAY +
    date.hour * MINUTES_PER_HOUR +
    date.minute
  )
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** e.g. "Day 3 of Spring, Year 1012, 08:05" */
export function formatDate(time: number, cal: Calendar): string {
  const d = toCalendarDate(time, cal)
  return `Day ${d.day} of ${d.seasonName}, ${cal.yearLabel} ${d.year}, ${pad2(d.hour)}:${pad2(d.minute)}`
}

/** Human duration, e.g. "2 years, 1 season" or "3 days, 4 hours". */
export function formatDuration(minutes: number, cal: Calendar): string {
  const parts: string[] = []
  let rest = Math.max(0, Math.floor(minutes))
  const units: [string, number][] = [
    ['year', minutesPerYear(cal)],
    ['season', minutesPerSeason(cal)],
    ['day', MINUTES_PER_DAY],
    ['hour', MINUTES_PER_HOUR],
    ['minute', 1],
  ]
  for (const [name, size] of units) {
    const n = Math.floor(rest / size)
    if (n > 0) {
      parts.push(`${n} ${name}${n === 1 ? '' : 's'}`)
      rest -= n * size
    }
    if (parts.length === 2) break
  }
  return parts.length ? parts.join(', ') : '0 minutes'
}
