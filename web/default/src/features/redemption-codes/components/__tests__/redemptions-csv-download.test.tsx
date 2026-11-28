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
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'

import { useDataTable } from '@/components/data-table'
import { api } from '@/lib/api'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { getRedemptions } from '../../api'
import type { Redemption } from '../../types'
import { DataTableBulkActions } from '../data-table-bulk-actions'
import { RedemptionsProvider, useRedemptions } from '../redemptions-provider'

const codes: Redemption[] = [11, 22, 33].map((id) => ({
  id,
  user_id: 1,
  name: `code-${id}`,
  key: `key-${id}`,
  status: 1,
  quota: 250000,
  created_time: 1,
  redeemed_time: 0,
  expired_time: 0,
  used_user_id: 0,
}))
const columns = [{ accessorKey: 'name' }]
const clients: QueryClient[] = []

type Download = { filename: string; blob: Blob }

function captureDownloads() {
  const downloads: Download[] = []
  let currentBlob: Blob
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn((blob: Blob) => {
        currentBlob = blob
        return 'blob:redemption-csv'
      }),
      revokeObjectURL: vi.fn(),
    })
  )
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
    function (this: HTMLAnchorElement) {
      downloads.push({ filename: this.download, blob: currentBlob })
    }
  )
  return downloads
}

function readDownload(download: Download): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result)), {
      once: true,
    })
    reader.addEventListener('error', () => reject(reader.error), { once: true })
    reader.readAsText(download.blob)
  })
}

async function firstBytes(download: Download): Promise<number[]> {
  return [...new Uint8Array(await download.blob.arrayBuffer())].slice(0, 3)
}

function RedemptionList() {
  const { refreshTrigger } = useRedemptions()
  const { data } = useQuery({
    queryKey: ['redemptions', refreshTrigger],
    queryFn: () => getRedemptions(),
  })
  const { table } = useDataTable({
    data: data?.data?.items ?? [],
    columns,
    enableRowSelection: true,
    getRowId: (row) => String(row.id),
  })
  return (
    <>
      {table.getRowModel().rows.map((row) => (
        <label key={row.id}>
          <input
            type='checkbox'
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
          />
          {row.original.name}
        </label>
      ))}
      <DataTableBulkActions table={table} />
    </>
  )
}

async function setup() {
  vi.spyOn(api, 'get').mockImplementation(async () => ({
    data: {
      success: true,
      data: { items: codes, total: codes.length },
    },
  }))
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  render(
    <QueryClientProvider client={client}>
      <RedemptionsProvider>
        <RedemptionList />
      </RedemptionsProvider>
    </QueryClientProvider>
  )
  await screen.findByRole('checkbox', { name: 'code-11' })
  return userEvent.setup()
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  useSystemConfigStore
    .getState()
    .setConfig({ currency: { ...DEFAULT_CURRENCY_CONFIG } })
  localStorage.clear()
  for (const client of clients) client.clear()
  clients.length = 0
})

test('download action appears only after rows are selected', async () => {
  await setup()
  expect(
    screen.queryByRole('button', { name: 'Download selected codes as CSV' })
  ).not.toBeInTheDocument()
})

test('clicking download saves the selected codes as one CSV file', async () => {
  const downloads = captureDownloads()
  const user = await setup()

  await user.click(screen.getByRole('checkbox', { name: 'code-11' }))
  await user.click(screen.getByRole('checkbox', { name: 'code-22' }))
  await user.click(
    screen.getByRole('button', { name: 'Download selected codes as CSV' })
  )

  expect(downloads).toHaveLength(1)
  const download = downloads[0]
  expect(download.filename).toMatch(/^redemption-codes-\d{8}-\d{6}\.csv$/)
  expect(download.blob.type).toBe('text/csv;charset=utf-8')
  expect(await firstBytes(download)).toEqual([0xef, 0xbb, 0xbf])
  const content = await readDownload(download)
  const lines = content.split('\r\n').filter(Boolean)
  expect(lines).toHaveLength(3)
  expect(lines[0]).toBe(
    '"ID","Name","Status","Redemption Code","Quota","Created","Expires","Redeemed By"'
  )
  expect(lines[1]).toContain('"11","code-11"')
  expect(lines[1]).toContain('"key-11"')
  expect(lines[2]).toContain('"22","code-22"')
  expect(lines[2]).toContain('"key-22"')
  expect(content).not.toContain('code-33')
})
