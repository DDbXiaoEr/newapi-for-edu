/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { BillingExpressionError, type TimeFunction } from './types'

export type BillingPeakDateRange = {
  /** YYYY-MM-DD, inclusive. */
  start: string
  /** YYYY-MM-DD, inclusive; empty means the same day as start. */
  end?: string
}

export type BillingPeakPeriod = {
  /** Go weekday numbers: 0=Sunday, 6=Saturday. */
  days: number[]
  /** Local calendar date ranges selected instead of weekdays. */
  date_ranges?: BillingPeakDateRange[]
  /** HH:MM, inclusive start. */
  start: string
  /** HH:MM, exclusive end; 24:00 is allowed. */
  end: string
}

export type BillingPeakSchedule = {
  enabled?: boolean
  timezone: string
  periods: BillingPeakPeriod[]
  /** Local dates always charged at the off-peak price, e.g. public holidays. */
  off_peak_date_ranges?: BillingPeakDateRange[]
}

export type PeakFallback = 'peak' | 'off_peak'

export const DEFAULT_PEAK_SCHEDULE: BillingPeakSchedule = {
  enabled: true,
  timezone: 'Asia/Shanghai',
  periods: [
    { days: [1, 2, 3, 4, 5], start: '09:00', end: '12:00' },
    { days: [1, 2, 3, 4, 5], start: '14:00', end: '18:00' },
  ],
  off_peak_date_ranges: [],
}

let defaultPeakSchedule: BillingPeakSchedule = clonePeakSchedule(
  DEFAULT_PEAK_SCHEDULE
)

function cloneDateRanges(
  ranges: BillingPeakDateRange[] | undefined
): BillingPeakDateRange[] {
  return (ranges ?? []).map((range) => ({
    start: range.start ?? '',
    end: range.end ?? '',
  }))
}

function clonePeakSchedule(schedule: BillingPeakSchedule): BillingPeakSchedule {
  return {
    enabled: schedule.enabled !== false,
    timezone: schedule.timezone ?? '',
    periods: (schedule.periods ?? []).map((period) => ({
      days: [...(period.days ?? [])],
      date_ranges: cloneDateRanges(period.date_ranges),
      start: period.start ?? '',
      end: period.end ?? '',
    })),
    off_peak_date_ranges: cloneDateRanges(schedule.off_peak_date_ranges),
  }
}

export function setDefaultPeakSchedule(schedule: BillingPeakSchedule): void {
  defaultPeakSchedule = clonePeakSchedule(schedule)
}

export function getDefaultPeakSchedule(): BillingPeakSchedule {
  return defaultPeakSchedule
}

/** Resolve the master switch using a model's fallback price selection. */
export function resolvePeakScheduleForFallback(
  schedule: BillingPeakSchedule,
  fallback: PeakFallback | string | undefined
): BillingPeakSchedule {
  if (schedule.enabled !== false) return schedule
  const base = {
    enabled: true,
    timezone: schedule.timezone,
    off_peak_date_ranges: [],
  }
  if (fallback === 'peak') {
    return {
      ...base,
      periods: [{ days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '24:00' }],
    }
  }
  return { ...base, periods: [] }
}

export function parsePeakSchedule(raw: unknown): BillingPeakSchedule | null {
  if (typeof raw === 'string') {
    try {
      return parsePeakSchedule(JSON.parse(raw) as unknown)
    } catch {
      return null
    }
  }
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.timezone !== 'string') return null
  const rawPeriods = value.periods ?? []
  if (!Array.isArray(rawPeriods)) return null
  const parseRanges = (rawRanges: unknown): BillingPeakDateRange[] | null => {
    if (rawRanges === undefined || rawRanges === null) return []
    if (!Array.isArray(rawRanges)) return null
    const ranges: BillingPeakDateRange[] = []
    for (const entry of rawRanges) {
      if (!entry || typeof entry !== 'object') return null
      const range = entry as Record<string, unknown>
      if (
        typeof range.start !== 'string' ||
        (range.end !== undefined && typeof range.end !== 'string')
      ) {
        return null
      }
      ranges.push({ start: range.start, end: (range.end as string) ?? '' })
    }
    return ranges
  }
  const periods: BillingPeakPeriod[] = []
  for (const entry of rawPeriods) {
    if (!entry || typeof entry !== 'object') return null
    const period = entry as Record<string, unknown>
    const days = period.days ?? []
    const dateRanges = parseRanges(period.date_ranges)
    if (
      !Array.isArray(days) ||
      !days.every((day) => typeof day === 'number' && Number.isInteger(day)) ||
      dateRanges === null ||
      typeof period.start !== 'string' ||
      typeof period.end !== 'string'
    ) {
      return null
    }
    periods.push({
      days: days as number[],
      date_ranges: dateRanges,
      start: period.start,
      end: period.end,
    })
  }
  const offPeakDateRanges = parseRanges(value.off_peak_date_ranges)
  if (offPeakDateRanges === null) return null
  return {
    enabled: value.enabled !== false,
    timezone: value.timezone,
    periods,
    off_peak_date_ranges: offPeakDateRanges,
  }
}

function parseClock(value: string, allowEndOfDay: boolean): number | null {
  const trimmed = value.trim()
  if (trimmed === '24:00') return allowEndOfDay ? 1440 : null
  const match = trimmed.match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return hour * 60 + minute
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

function validateDateRanges(
  ranges: BillingPeakDateRange[],
  label: string
): string | null {
  for (const range of ranges) {
    const start = range.start.trim()
    const end = range.end?.trim() || start
    if (!start) return `${label} requires a start date.`
    if (!isValidDate(start) || !isValidDate(end)) {
      return 'Enter dates in YYYY-MM-DD format.'
    }
    if (end < start) {
      return 'End date must not be before start date.'
    }
  }
  return null
}

export function validatePeakSchedule(
  schedule: BillingPeakSchedule
): string | null {
  const timezone = schedule.timezone.trim()
  if (timezone === 'Local') return 'timezone must be an IANA name, not Local'
  if (timezone) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: timezone }).format(0)
    } catch {
      return 'Choose a valid IANA timezone.'
    }
  }
  for (let index = 0; index < schedule.periods.length; index++) {
    const period = schedule.periods[index]
    const dateRanges = period.date_ranges ?? []
    if (period.days.length === 0 && dateRanges.length === 0) {
      return 'Each peak period needs at least one weekday or date.'
    }
    if (
      new Set(period.days).size !== period.days.length ||
      period.days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
    ) {
      return 'Choose valid weekdays.'
    }
    const dateError = validateDateRanges(dateRanges, 'Peak date range')
    if (dateError) return dateError
    const start = parseClock(period.start, false)
    const end = parseClock(period.end, true)
    if (start === null || end === null) {
      return 'Enter times in HH:MM format.'
    }
    if (start === end) {
      return 'Start and end must differ; use 00:00-24:00 for all day.'
    }
  }
  const offPeakError = validateDateRanges(
    schedule.off_peak_date_ranges ?? [],
    'Off-peak date range'
  )
  if (offPeakError) return offPeakError
  return null
}

type BillingZoneParts = Record<TimeFunction, number> & { year: number }

function billingZoneParts(now: Date, zone: string): BillingZoneParts {
  if (!Number.isFinite(now.getTime())) {
    throw new BillingExpressionError({
      code: 'type',
      detail: 'simulation time',
    })
  }
  const timezone = zone.trim() || 'UTC'
  // Go's Local refers to the server's process zone, which the browser cannot know.
  if (timezone === 'Local') {
    throw new BillingExpressionError({
      code: 'unsupported',
      detail: 'server Local timezone',
    })
  }
  let formatter: Intl.DateTimeFormat
  try {
    if (!/^[A-Z][A-Za-z0-9_+-]*(?:\/[A-Z][A-Za-z0-9_+-]*)*$/.test(timezone)) {
      throw new RangeError('timezone')
    }
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
    const resolved = formatter.resolvedOptions().timeZone
    if (
      resolved.toLowerCase() === timezone.toLowerCase() &&
      resolved !== timezone
    ) {
      throw new RangeError('timezone')
    }
  } catch {
    return {
      year: now.getUTCFullYear(),
      hour: now.getUTCHours(),
      minute: now.getUTCMinutes(),
      weekday: now.getUTCDay(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
    }
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(now).map((part) => [part.type, part.value])
  )
  return {
    year: Number(parts.year),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
      parts.weekday
    ),
    month: Number(parts.month),
    day: Number(parts.day),
  }
}

export function timeInBillingZone(
  now: Date,
  zone: string
): Record<TimeFunction, number> {
  const { year: _year, ...timeValues } = billingZoneParts(now, zone)
  return timeValues
}

function dateInRanges(
  date: string,
  ranges: BillingPeakDateRange[] | undefined
): boolean {
  return (ranges ?? []).some((range) => {
    const start = range.start.trim()
    if (!start) return false
    const end = range.end?.trim() || start
    return date >= start && date <= end
  })
}

function localDateKey(parts: BillingZoneParts): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

function previousLocalDate(parts: BillingZoneParts): {
  weekday: number
  date: string
} {
  const current = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day) - 24 * 60 * 60 * 1000
  )
  return {
    weekday: current.getUTCDay(),
    date: `${String(current.getUTCFullYear()).padStart(4, '0')}-${String(current.getUTCMonth() + 1).padStart(2, '0')}-${String(current.getUTCDate()).padStart(2, '0')}`,
  }
}

function periodMatchesDate(
  period: BillingPeakPeriod,
  weekday: number,
  date: string
): boolean {
  if (period.days.includes(weekday)) return true
  return dateInRanges(date, period.date_ranges)
}

export function isPeakAt(now: Date, schedule: BillingPeakSchedule): boolean {
  if (schedule.enabled === false || schedule.periods.length === 0) return false
  const local = billingZoneParts(now, schedule.timezone || 'UTC')
  const localDate = localDateKey(local)
  if (dateInRanges(localDate, schedule.off_peak_date_ranges)) return false
  const minute = local.hour * 60 + local.minute
  const previous = previousLocalDate(local)
  for (const period of schedule.periods) {
    if (period.days.length === 0 && !(period.date_ranges ?? []).length) continue
    const start = parseClock(period.start, false)
    const end = parseClock(period.end, true)
    if (start === null || end === null || start === end) continue
    if (start < end) {
      if (
        periodMatchesDate(period, local.weekday, localDate) &&
        minute >= start &&
        minute < end
      ) {
        return true
      }
      continue
    }
    if (
      minute >= start &&
      periodMatchesDate(period, local.weekday, localDate)
    ) {
      return true
    }
    if (
      minute < end &&
      periodMatchesDate(period, previous.weekday, previous.date)
    ) {
      return true
    }
  }
  return false
}
