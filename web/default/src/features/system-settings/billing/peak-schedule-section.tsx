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
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Combobox } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { COMMON_TIMEZONES } from '@/features/pricing/lib/billing-expr'
import {
  DEFAULT_PEAK_SCHEDULE,
  parsePeakSchedule,
  setDefaultPeakSchedule,
  validatePeakSchedule,
  type BillingPeakDateRange,
  type BillingPeakSchedule,
} from '@/features/pricing/lib/billing-expression/peak-schedule'
import { toIntlLocale } from '@/i18n/languages'

import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

type DraftDateRange = { id: string; start: string; end: string }
type PeriodMode = 'weekdays' | 'dates'
type DraftPeriod = {
  id: string
  mode: PeriodMode
  days: number[]
  dateRanges: DraftDateRange[]
  start: string
  end: string
}
type DraftSchedule = {
  enabled: boolean
  timezone: string
  periods: DraftPeriod[]
  offPeakDateRanges: DraftDateRange[]
}

let nextId = 0
function createDateRange(): DraftDateRange {
  return { id: `peak-date-${++nextId}`, start: '', end: '' }
}

function withIds(schedule: BillingPeakSchedule): DraftSchedule {
  return {
    enabled: schedule.enabled !== false,
    timezone: schedule.timezone,
    periods: schedule.periods.map((period) => {
      const dateRanges = (period.date_ranges ?? []).map((range) => ({
        id: `peak-date-${++nextId}`,
        start: range.start,
        end: range.end ?? '',
      }))
      return {
        id: `peak-period-${++nextId}`,
        mode:
          period.days.length === 0 && dateRanges.length > 0
            ? 'dates'
            : 'weekdays',
        days: [...period.days],
        dateRanges,
        start: period.start,
        end: period.end,
      }
    }),
    offPeakDateRanges: (schedule.off_peak_date_ranges ?? []).map((range) => ({
      id: `peak-date-${++nextId}`,
      start: range.start,
      end: range.end ?? '',
    })),
  }
}

function serializeDateRanges(ranges: DraftDateRange[]): BillingPeakDateRange[] {
  return ranges.map((range) => {
    const start = range.start.trim()
    return { start, end: range.end.trim() || start }
  })
}

function toBillingSchedule(schedule: DraftSchedule): BillingPeakSchedule {
  return {
    enabled: schedule.enabled,
    timezone: schedule.timezone.trim(),
    periods: schedule.periods.map((period) => ({
      days:
        period.mode === 'weekdays'
          ? [...period.days].sort((left, right) => left - right)
          : [],
      date_ranges:
        period.mode === 'dates' ? serializeDateRanges(period.dateRanges) : [],
      start: period.start.trim(),
      end: period.end.trim(),
    })),
    off_peak_date_ranges: serializeDateRanges(schedule.offPeakDateRanges),
  }
}

function serializeSchedule(schedule: DraftSchedule): string {
  return JSON.stringify({
    enabled: schedule.enabled,
    timezone: schedule.timezone.trim(),
    periods: schedule.periods.map((period) => ({
      ...(period.mode === 'dates'
        ? { date_ranges: serializeDateRanges(period.dateRanges) }
        : {
            days: [...period.days].sort((left, right) => left - right),
          }),
      start: period.start.trim(),
      end: period.end.trim(),
    })),
    ...(schedule.offPeakDateRanges.length > 0
      ? {
          off_peak_date_ranges: serializeDateRanges(schedule.offPeakDateRanges),
        }
      : {}),
  })
}

function DateRangesEditor(props: {
  startLabelKey: string
  endLabelKey: string
  startAriaLabel: (index: number) => string
  endAriaLabel: (index: number) => string
  removeLabel: (index: number) => string
  addLabelKey: string
  ranges: DraftDateRange[]
  onChange: (ranges: DraftDateRange[]) => void
}) {
  const { t } = useTranslation()
  const updateRange = (
    id: string,
    change: Partial<BillingPeakDateRange>
  ): void => {
    props.onChange(
      props.ranges.map((range) =>
        range.id === id ? { ...range, ...change } : range
      )
    )
  }
  return (
    <div className='space-y-2'>
      {props.ranges.map((range, index) => (
        <div key={range.id} className='flex flex-wrap items-end gap-2'>
          <div className='grid gap-1'>
            <Label htmlFor={`${range.id}-start`}>
              {t(props.startLabelKey)}
            </Label>
            <Input
              id={`${range.id}-start`}
              type='date'
              aria-label={props.startAriaLabel(index + 1)}
              value={range.start}
              onChange={(event) =>
                updateRange(range.id, { start: event.target.value })
              }
              className='w-40'
            />
          </div>
          <div className='grid gap-1'>
            <Label htmlFor={`${range.id}-end`}>{t(props.endLabelKey)}</Label>
            <Input
              id={`${range.id}-end`}
              type='date'
              aria-label={props.endAriaLabel(index + 1)}
              value={range.end}
              min={range.start || undefined}
              onChange={(event) =>
                updateRange(range.id, { end: event.target.value })
              }
              className='w-40'
            />
          </div>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            aria-label={props.removeLabel(index + 1)}
            onClick={() =>
              props.onChange(
                props.ranges.filter((item) => item.id !== range.id)
              )
            }
          >
            <Trash2 aria-hidden='true' />
          </Button>
        </div>
      ))}
      <Button
        type='button'
        variant='outline'
        size='sm'
        onClick={() => props.onChange([...props.ranges, createDateRange()])}
      >
        <Plus aria-hidden='true' />
        {t(props.addLabelKey)}
      </Button>
    </div>
  )
}

export function PeakScheduleSection(props: { rawSchedule: string }) {
  const { t, i18n } = useTranslation()
  const updateOption = useUpdateOption()
  const savedSchedule = useMemo(
    () =>
      withIds(
        parsePeakSchedule(props.rawSchedule) ?? {
          enabled: DEFAULT_PEAK_SCHEDULE.enabled !== false,
          timezone: DEFAULT_PEAK_SCHEDULE.timezone,
          periods: DEFAULT_PEAK_SCHEDULE.periods,
        }
      ),
    [props.rawSchedule]
  )
  const [schedule, setSchedule] = useState<DraftSchedule>(savedSchedule)

  useEffect(() => {
    setSchedule(savedSchedule)
  }, [savedSchedule])

  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const weekdayLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      timeZone: 'UTC',
    })
    return Array.from({ length: 7 }, (_, day) => ({
      value: day,
      label: formatter.format(new Date(Date.UTC(2026, 0, 4 + day))),
    }))
  }, [locale])

  const zones = useMemo(() => {
    const options = COMMON_TIMEZONES.map((zone) => ({
      value: zone.value,
      label: zone.label,
    }))
    if (
      schedule.timezone &&
      !options.some((option) => option.value === schedule.timezone)
    ) {
      options.push({
        value: schedule.timezone,
        label: schedule.timezone,
      })
    }
    return options
  }, [schedule.timezone])

  const validationError = validatePeakSchedule(toBillingSchedule(schedule))
  const dirty = serializeSchedule(schedule) !== serializeSchedule(savedSchedule)

  const updatePeriod = (id: string, change: Partial<DraftPeriod>) => {
    setSchedule((current) => ({
      ...current,
      periods: current.periods.map((period) =>
        period.id === id ? { ...period, ...change } : period
      ),
    }))
  }

  const changePeriodMode = (id: string, mode: PeriodMode) => {
    setSchedule((current) => ({
      ...current,
      periods: current.periods.map((period) => {
        if (period.id !== id) return period
        if (mode === 'dates') {
          return {
            ...period,
            mode,
            dateRanges:
              period.dateRanges.length > 0
                ? period.dateRanges
                : [createDateRange()],
          }
        }
        return {
          ...period,
          mode,
          days: period.days.length > 0 ? period.days : [1, 2, 3, 4, 5],
        }
      }),
    }))
  }

  const toggleDay = (id: string, day: number, checked: boolean) => {
    setSchedule((current) => ({
      ...current,
      periods: current.periods.map((period) => {
        if (period.id !== id) return period
        const days = checked
          ? [...new Set([...period.days, day])]
          : period.days.filter((value) => value !== day)
        return { ...period, days }
      }),
    }))
  }

  const reset = () => setSchedule(savedSchedule)

  const save = async () => {
    if (validationError) return
    const serialized = serializeSchedule(schedule)
    const normalized = parsePeakSchedule(serialized)
    if (!normalized) return
    await updateOption.mutateAsync({
      key: 'billing_setting.peak_schedule',
      value: serialized,
    })
    setDefaultPeakSchedule(normalized)
  }

  return (
    <SettingsSection title={t('Peak / Off-peak Schedule')}>
      <SettingsPageFormActions
        onSave={() => void save()}
        onReset={reset}
        isSaving={updateOption.isPending}
        isSaveDisabled={!dirty || Boolean(validationError)}
        isResetDisabled={!dirty}
        saveLabel='Save peak/off-peak schedule'
      />
      <p className='text-muted-foreground text-sm'>
        {t(
          'Configure the shared peak periods for peak() in billing expressions. Times outside these periods use the off-peak price, for example: peak() ? tier("peak", p * 3 + c * 9) : tier("off_peak", p * 1.5 + c * 4.5).'
        )}
      </p>
      <p className='text-muted-foreground text-xs'>
        {t(
          'Only peak periods are configured here. Every time outside these periods is automatically off-peak (the complement), and peak() is used as the peak condition.'
        )}
      </p>
      <div className='flex items-center justify-between gap-4 rounded-xl border p-3'>
        <div className='space-y-1'>
          <Label htmlFor='peak-schedule-enabled'>
            {t('Enable peak/off-peak billing')}
          </Label>
          <p className='text-muted-foreground text-xs'>
            {t(
              'When disabled, each model uses the price selected in its model pricing settings (peak or off-peak) for peak() expressions.'
            )}
          </p>
        </div>
        <Switch
          id='peak-schedule-enabled'
          aria-label={t('Enable peak/off-peak billing')}
          checked={schedule.enabled}
          onCheckedChange={(checked) =>
            setSchedule((current) => ({ ...current, enabled: checked }))
          }
        />
      </div>
      <div className='grid max-w-md gap-2'>
        <Label htmlFor='peak-schedule-timezone'>{t('Timezone')}</Label>
        <Combobox
          id='peak-schedule-timezone'
          aria-label={t('Timezone')}
          options={zones}
          value={schedule.timezone}
          allowCustomValue
          onValueChange={(timezone) =>
            timezone !== null &&
            setSchedule((current) => ({ ...current, timezone }))
          }
        />
      </div>
      <div className='space-y-3'>
        <div className='flex items-center justify-between gap-3'>
          <div>
            <h4 className='text-sm font-medium'>{t('Peak periods')}</h4>
            <p className='text-muted-foreground text-xs'>
              {t('Periods crossing midnight use the start day.')}
            </p>
          </div>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={() =>
              setSchedule((current) => ({
                ...current,
                periods: [
                  ...current.periods,
                  {
                    id: `peak-period-${++nextId}`,
                    mode: 'weekdays',
                    days: [1, 2, 3, 4, 5],
                    dateRanges: [],
                    start: '09:00',
                    end: '18:00',
                  },
                ],
              }))
            }
          >
            <Plus aria-hidden='true' />
            {t('Add peak period')}
          </Button>
        </div>
        {schedule.periods.length === 0 && (
          <p className='text-muted-foreground rounded-lg border border-dashed p-4 text-sm'>
            {t(
              'No peak periods configured; peak() matches no time and all requests use the off-peak price.'
            )}
          </p>
        )}
        {schedule.periods.map((period, index) => (
          <section
            key={period.id}
            aria-label={t('Peak period {{index}}', { index: index + 1 })}
            className='bg-muted/20 space-y-3 rounded-xl border p-3'
          >
            <div className='flex items-center justify-between gap-3'>
              <span className='text-sm font-medium'>
                {t('Peak period {{index}}', { index: index + 1 })}
              </span>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                aria-label={t('Remove peak period {{index}}', {
                  index: index + 1,
                })}
                onClick={() =>
                  setSchedule((current) => ({
                    ...current,
                    periods: current.periods.filter(
                      (item) => item.id !== period.id
                    ),
                  }))
                }
              >
                <Trash2 aria-hidden='true' />
                {t('Remove')}
              </Button>
            </div>
            <div className='flex flex-wrap items-end gap-3'>
              <div className='grid gap-1'>
                <Label htmlFor={`${period.id}-mode`}>
                  {t('Date selection')}
                </Label>
                <Select
                  items={[
                    { value: 'weekdays', label: t('By weekday') },
                    { value: 'dates', label: t('By date') },
                  ]}
                  value={period.mode}
                  onValueChange={(mode) =>
                    mode && changePeriodMode(period.id, mode as PeriodMode)
                  }
                >
                  <SelectTrigger
                    id={`${period.id}-mode`}
                    aria-label={t('Peak period {{index}} date selection', {
                      index: index + 1,
                    })}
                    className='w-36'
                    size='sm'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectItem value='weekdays'>{t('By weekday')}</SelectItem>
                    <SelectItem value='dates'>{t('By date')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {period.mode === 'weekdays' ? (
              <div className='flex flex-wrap gap-3'>
                {weekdayLabels.map((day) => (
                  <label
                    key={day.value}
                    className='flex items-center gap-1.5 text-sm'
                  >
                    <Checkbox
                      checked={period.days.includes(day.value)}
                      onCheckedChange={(checked) =>
                        toggleDay(period.id, day.value, checked === true)
                      }
                    />
                    <span>{day.label}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className='space-y-2'>
                <DateRangesEditor
                  startLabelKey='Start date'
                  endLabelKey='End date (optional)'
                  startAriaLabel={(dateIndex) =>
                    t('Peak period {{index}} date {{dateIndex}} start date', {
                      index: index + 1,
                      dateIndex,
                    })
                  }
                  endAriaLabel={(dateIndex) =>
                    t('Peak period {{index}} date {{dateIndex}} end date', {
                      index: index + 1,
                      dateIndex,
                    })
                  }
                  removeLabel={(dateIndex) =>
                    t('Remove peak date {{index}}', {
                      index: index + 1,
                      dateIndex,
                    })
                  }
                  addLabelKey='Add date range'
                  ranges={period.dateRanges}
                  onChange={(dateRanges) =>
                    updatePeriod(period.id, { dateRanges })
                  }
                />
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Leave the end date empty for a single day. Dates outside the selected ranges are off-peak unless another peak period matches.'
                  )}
                </p>
              </div>
            )}
            <div className='flex flex-wrap items-end gap-3'>
              <div className='grid gap-1'>
                <Label htmlFor={`peak-start-${index}`}>{t('Start time')}</Label>
                <Input
                  id={`peak-start-${index}`}
                  aria-label={t('Peak period {{index}} start time', {
                    index: index + 1,
                  })}
                  value={period.start}
                  placeholder='09:00'
                  inputMode='numeric'
                  onChange={(event) =>
                    updatePeriod(period.id, { start: event.target.value })
                  }
                  className='w-28'
                />
              </div>
              <div className='grid gap-1'>
                <Label htmlFor={`peak-end-${index}`}>{t('End time')}</Label>
                <Input
                  id={`peak-end-${index}`}
                  aria-label={t('Peak period {{index}} end time', {
                    index: index + 1,
                  })}
                  value={period.end}
                  placeholder='18:00'
                  inputMode='numeric'
                  onChange={(event) =>
                    updatePeriod(period.id, { end: event.target.value })
                  }
                  className='w-28'
                />
              </div>
            </div>
          </section>
        ))}
      </div>
      <div className='space-y-3 rounded-xl border p-3'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='space-y-1'>
            <h4 className='text-sm font-medium'>
              {t('Off-peak exception dates')}
            </h4>
            <p className='text-muted-foreground text-xs'>
              {t(
                'Dates in these ranges are always billed at the off-peak price (for example public holidays), even when they match a peak period.'
              )}
            </p>
          </div>
        </div>
        {schedule.offPeakDateRanges.length === 0 && (
          <p className='text-muted-foreground text-xs'>
            {t('No off-peak exception dates configured.')}
          </p>
        )}
        <DateRangesEditor
          startLabelKey='Start date'
          endLabelKey='End date (optional)'
          startAriaLabel={(dateIndex) =>
            t('Off-peak date {{index}} start date', { index: dateIndex })
          }
          endAriaLabel={(dateIndex) =>
            t('Off-peak date {{index}} end date', { index: dateIndex })
          }
          removeLabel={(dateIndex) =>
            t('Remove off-peak date {{index}}', { index: dateIndex })
          }
          addLabelKey='Add off-peak date'
          ranges={schedule.offPeakDateRanges}
          onChange={(offPeakDateRanges) =>
            setSchedule((current) => ({
              ...current,
              offPeakDateRanges,
            }))
          }
        />
      </div>
      {validationError && (
        <Alert variant='destructive'>
          <AlertDescription>{t(validationError)}</AlertDescription>
        </Alert>
      )}
    </SettingsSection>
  )
}
