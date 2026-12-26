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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { PeakScheduleSection } from '../peak-schedule-section'

const rawSchedule =
  '{"enabled":true,"timezone":"Asia/Shanghai","periods":[{"days":[1,2,3,4,5],"start":"09:00","end":"12:00"}]}'

function Fixture(props: { rawSchedule: string }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <PeakScheduleSection rawSchedule={props.rawSchedule} />
      </SettingsPageProvider>
    </>
  )
}

function renderSection(schedule = rawSchedule) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <Fixture rawSchedule={schedule} />
    </QueryClientProvider>
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('edits a peak period and saves the shared schedule option', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  renderSection()
  const start = screen.getByRole('textbox', {
    name: 'Peak period 1 start time',
  })
  await userEvent.clear(start)
  await userEvent.type(start, '14:30')
  await userEvent.click(
    screen.getByRole('button', { name: 'Save peak/off-peak schedule' })
  )
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const [url, payload] = put.mock.calls[0] as [
    string,
    { key: string; value: string },
  ]
  expect(url).toBe('/api/option/')
  expect(payload.key).toBe('billing_setting.peak_schedule')
  expect(JSON.parse(payload.value)).toEqual({
    enabled: true,
    timezone: 'Asia/Shanghai',
    periods: [{ days: [1, 2, 3, 4, 5], start: '14:30', end: '12:00' }],
  })
})

test('toggles peak/off-peak billing off and saves the master switch', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  renderSection()
  await userEvent.click(
    screen.getByRole('switch', { name: 'Enable peak/off-peak billing' })
  )
  await userEvent.click(
    screen.getByRole('button', { name: 'Save peak/off-peak schedule' })
  )
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const [, payload] = put.mock.calls[0] as [
    string,
    { key: string; value: string },
  ]
  expect(JSON.parse(payload.value)).toMatchObject({ enabled: false })
})

test('blocks saving an invalid peak time and explains the error', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  renderSection()
  const end = screen.getByRole('textbox', { name: 'Peak period 1 end time' })
  await userEvent.clear(end)
  await userEvent.type(end, '25:00')
  expect(screen.getByText('Enter times in HH:MM format.')).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Save peak/off-peak schedule' })
  ).toBeDisabled()
  expect(put).not.toHaveBeenCalled()
})

test('configures peak periods by date and off-peak holiday dates', async () => {
  const put = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  renderSection()
  await userEvent.click(
    screen.getByRole('combobox', { name: 'Peak period 1 date selection' })
  )
  await userEvent.click(screen.getByRole('option', { name: 'By date' }))
  fireEvent.change(screen.getByLabelText('Peak period 1 date 1 start date'), {
    target: { value: '2026-10-01' },
  })
  fireEvent.change(screen.getByLabelText('Peak period 1 date 1 end date'), {
    target: { value: '2026-10-07' },
  })
  await userEvent.click(
    screen.getByRole('button', { name: 'Add off-peak date' })
  )
  fireEvent.change(screen.getByLabelText('Off-peak date 1 start date'), {
    target: { value: '2026-10-03' },
  })
  await userEvent.click(
    screen.getByRole('button', { name: 'Save peak/off-peak schedule' })
  )
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  const [, payload] = put.mock.calls[0] as [
    string,
    { key: string; value: string },
  ]
  expect(JSON.parse(payload.value)).toEqual({
    enabled: true,
    timezone: 'Asia/Shanghai',
    periods: [
      {
        date_ranges: [{ start: '2026-10-01', end: '2026-10-07' }],
        start: '09:00',
        end: '12:00',
      },
    ],
    off_peak_date_ranges: [{ start: '2026-10-03', end: '2026-10-03' }],
  })
})

test('blocks saving a date range whose end is before its start', async () => {
  renderSection()
  await userEvent.click(
    screen.getByRole('combobox', { name: 'Peak period 1 date selection' })
  )
  await userEvent.click(screen.getByRole('option', { name: 'By date' }))
  fireEvent.change(screen.getByLabelText('Peak period 1 date 1 start date'), {
    target: { value: '2026-10-07' },
  })
  fireEvent.change(screen.getByLabelText('Peak period 1 date 1 end date'), {
    target: { value: '2026-10-01' },
  })
  expect(
    screen.getByText('End date must not be before start date.')
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Save peak/off-peak schedule' })
  ).toBeDisabled()
})

test('removes and adds peak periods with stable accessible labels', async () => {
  renderSection()
  await userEvent.click(
    screen.getByRole('button', { name: 'Remove peak period 1' })
  )
  expect(
    screen.getByText(
      'No peak periods configured; peak() matches no time and all requests use the off-peak price.'
    )
  ).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Add peak period' }))
  expect(
    screen.getByRole('textbox', { name: 'Peak period 1 start time' })
  ).toHaveValue('09:00')
})
