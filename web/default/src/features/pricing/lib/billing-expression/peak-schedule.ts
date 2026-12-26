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

export type BillingPeakPeriod = {
  /** Go weekday numbers: 0=Sunday, 6=Saturday. */
  days: number[]
  /** HH:MM, inclusive start. */
  start: string
  /** HH:MM, exclusive end; 24:00 is allowed. */
  end: string
}

export type BillingPeakSchedule = {
  enabled?: boolean
  timezone: string
  periods: BillingPeakPeriod[]
}

export type PeakFallback = 'peak' | 'off_peak'

export const DEFAULT_PEAK_SCHEDULE: BillingPeakSchedule = {
  enabled: true,
  timezone: 'Asia/Shanghai',
  periods: [
    { days: [1, 2, 3, 4, 5], start: '09:00', end: '12:00' },
    { days: [1, 2, 3, 4, 5], start: '14:00', end: '18:00' },
  ],
}

let defaultPeakSchedule: BillingPeakSchedule = clonePeakSchedule(
  DEFAULT_PEAK_SCHEDULE
)

function clonePeakSchedule(schedule: BillingPeakSchedule): BillingPeakSchedule {
  return {
    enabled: schedule.enabled !== false,
    timezone: schedule.timezone ?? '',
    periods: (schedule.periods ?? []).map((period) => ({
      days: [...(period.days ?? [])],
      start: period.start ?? '',
      end: period.end ?? '',
    })),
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
  const periods: BillingPeakPeriod[] = []
  for (const entry of rawPeriods) {
    if (!entry || typeof entry !== 'object') return null
    const period = entry as Record<string, unknown>
    if (
      !Array.isArray(period.days) ||
      !period.days.every(
        (day) => typeof day === 'number' && Number.isInteger(day)
      ) ||
      typeof period.start !== 'string' ||
      typeof period.end !== 'string'
    ) {
      return null
    }
    periods.push({
      days: period.days as number[],
      start: period.start,
      end: period.end,
    })
  }
  return {
    enabled: value.enabled !== false,
    timezone: value.timezone,
    periods,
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
    if (period.days.length === 0) {
      return 'Each peak period needs at least one weekday.'
    }
    if (
      new Set(period.days).size !== period.days.length ||
      period.days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
    ) {
      return 'Choose valid weekdays.'
    }
    const start = parseClock(period.start, false)
    const end = parseClock(period.end, true)
    if (start === null || end === null) {
      return 'Enter times in HH:MM format.'
    }
    if (start === end) {
      return 'Start and end must differ; use 00:00-24:00 for all day.'
    }
  }
  return null
}

export function timeInBillingZone(
  now: Date,
  zone: string
): Record<TimeFunction, number> {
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
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
      parts.weekday
    ),
    month: Number(parts.month),
    day: Number(parts.day),
  }
}

export function isPeakAt(now: Date, schedule: BillingPeakSchedule): boolean {
  if (schedule.enabled === false || schedule.periods.length === 0) return false
  const local = timeInBillingZone(now, schedule.timezone || 'UTC')
  const minute = local.hour * 60 + local.minute
  for (const period of schedule.periods) {
    if (period.days.length === 0) continue
    const start = parseClock(period.start, false)
    const end = parseClock(period.end, true)
    if (start === null || end === null || start === end) continue
    if (start < end) {
      if (
        period.days.includes(local.weekday) &&
        minute >= start &&
        minute < end
      ) {
        return true
      }
      continue
    }
    if (minute >= start && period.days.includes(local.weekday)) return true
    if (minute < end && period.days.includes((local.weekday + 6) % 7)) {
      return true
    }
  }
  return false
}
