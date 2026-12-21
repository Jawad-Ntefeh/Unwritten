import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDuration,
  fromCalendarDate,
  MINUTES_PER_DAY,
  minutesPerSeason,
  minutesPerYear,
  toCalendarDate,
  type Calendar,
} from './time'

const cal: Calendar = { daysPerSeason: 30, seasonNames: ['A', 'B', 'C', 'D'], yearLabel: 'Year' }

describe('time', () => {
  it('derives season and year lengths from the calendar', () => {
    expect(minutesPerSeason(cal)).toBe(30 * MINUTES_PER_DAY)
    expect(minutesPerYear(cal)).toBe(120 * MINUTES_PER_DAY)
  })

  it('converts to and from calendar dates', () => {
    const date = { year: 1012, seasonIndex: 2, day: 17, hour: 8, minute: 5 }
    const t = fromCalendarDate(date, cal)
    expect(toCalendarDate(t, cal)).toEqual({ ...date, seasonName: 'C' })
    expect(toCalendarDate(0, cal)).toEqual({
      year: 0,
      seasonIndex: 0,
      seasonName: 'A',
      day: 1,
      hour: 0,
      minute: 0,
    })
  })

  it('rolls over at the end of a year', () => {
    const lastMinute = minutesPerYear(cal) - 1
    expect(toCalendarDate(lastMinute, cal)).toMatchObject({
      year: 0,
      seasonIndex: 3,
      day: 30,
      hour: 23,
      minute: 59,
    })
    expect(toCalendarDate(lastMinute + 1, cal)).toMatchObject({ year: 1, seasonIndex: 0, day: 1 })
  })

  it('formats dates and durations', () => {
    const t = fromCalendarDate({ year: 7, seasonIndex: 1, day: 3, hour: 8, minute: 5 }, cal)
    expect(formatDate(t, cal)).toBe('Day 3 of B, Year 7, 08:05')
    expect(formatDuration(30, cal)).toBe('30 minutes')
    expect(formatDuration(minutesPerYear(cal) + minutesPerSeason(cal) + 60, cal)).toBe(
      '1 year, 1 season',
    )
    expect(formatDuration(MINUTES_PER_DAY * 2 + 61, cal)).toBe('2 days, 1 hour')
    expect(formatDuration(0, cal)).toBe('0 minutes')
  })
})
