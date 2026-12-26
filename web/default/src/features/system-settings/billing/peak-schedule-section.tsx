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
import { Switch } from '@/components/ui/switch'
import { COMMON_TIMEZONES } from '@/features/pricing/lib/billing-expr'
import {
  DEFAULT_PEAK_SCHEDULE,
  parsePeakSchedule,
  setDefaultPeakSchedule,
  validatePeakSchedule,
  type BillingPeakSchedule,
} from '@/features/pricing/lib/billing-expression/peak-schedule'
import { toIntlLocale } from '@/i18n/languages'

import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

type DraftPeriod = BillingPeakSchedule['periods'][number] & { id: string }
type DraftSchedule = {
  enabled: boolean
  timezone: string
  periods: DraftPeriod[]
}

let nextPeriodId = 0
function withPeriodIds(schedule: BillingPeakSchedule): DraftSchedule {
  return {
    enabled: schedule.enabled !== false,
    timezone: schedule.timezone,
    periods: schedule.periods.map((period) => ({
      ...period,
      days: [...period.days],
      id: `peak-period-${++nextPeriodId}`,
    })),
  }
}

function serializeSchedule(schedule: DraftSchedule): string {
  return JSON.stringify({
    enabled: schedule.enabled,
    timezone: schedule.timezone.trim(),
    periods: schedule.periods.map((period) => ({
      days: [...period.days].sort((left, right) => left - right),
      start: period.start.trim(),
      end: period.end.trim(),
    })),
  })
}

export function PeakScheduleSection(props: { rawSchedule: string }) {
  const { t, i18n } = useTranslation()
  const updateOption = useUpdateOption()
  const savedSchedule = useMemo(
    () =>
      withPeriodIds(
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

  const validationError = validatePeakSchedule(schedule)
  const dirty = serializeSchedule(schedule) !== serializeSchedule(savedSchedule)

  const updatePeriod = (
    id: string,
    change: Partial<BillingPeakSchedule['periods'][number]>
  ) => {
    setSchedule((current) => ({
      ...current,
      periods: current.periods.map((period) =>
        period.id === id ? { ...period, ...change } : period
      ),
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
                    id: `peak-period-${++nextPeriodId}`,
                    days: [1, 2, 3, 4, 5],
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
      {validationError && (
        <Alert variant='destructive'>
          <AlertDescription>{t(validationError)}</AlertDescription>
        </Alert>
      )}
    </SettingsSection>
  )
}
