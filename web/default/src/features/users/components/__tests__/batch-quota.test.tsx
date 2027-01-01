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
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster, toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import type { User } from '../../types'
import { BatchUserQuotaDialog } from '../batch-user-quota-dialog'
import { DataTableBulkActions } from '../data-table-bulk-actions'
import { UsersProvider } from '../users-provider'

const alice: User = {
  id: 1,
  username: 'alice',
  display_name: 'Alice',
  role: 1,
  status: 1,
  quota: 0,
  used_quota: 0,
  request_count: 0,
  group: 'default',
}
const bob: User = {
  id: 2,
  username: 'bob',
  display_name: 'Bob',
  role: 1,
  status: 1,
  quota: 0,
  used_quota: 0,
  request_count: 0,
  group: 'default',
}

const queryClients: QueryClient[] = []

function renderWithProviders(children: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  queryClients.push(queryClient)
  return render(
    <QueryClientProvider client={queryClient}>
      <UsersProvider>{children}</UsersProvider>
      <Toaster />
    </QueryClientProvider>
  )
}

function SelectedUsersBulkActions(props: { users: User[] }) {
  const columns: ColumnDef<User>[] = [
    {
      id: 'username',
      accessorKey: 'username',
    },
  ]
  const table = useReactTable({
    data: props.users,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => String(row.id),
    enableRowSelection: true,
    initialState: {
      rowSelection: Object.fromEntries(
        props.users.map((user) => [String(user.id), true])
      ),
    },
  })
  return <DataTableBulkActions table={table} />
}

afterEach(() => {
  toast.dismiss()
  cleanup()
  for (const client of queryClients) client.clear()
  queryClients.length = 0
  vi.restoreAllMocks()
})

it('opens the batch quota dialog from selected users and submits the adjustment', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { updated: 2, skipped: 0, ids: [1, 2] } },
  })
  renderWithProviders(<SelectedUsersBulkActions users={[alice, bob]} />)

  await userEvent.click(
    screen.getByRole('button', { name: 'Batch Adjust Quota' })
  )
  expect(
    await screen.findByRole('dialog', { name: 'Batch Adjust Quota' })
  ).toBeVisible()
  expect(screen.getByText(/each of the 2 selected users/)).toBeVisible()

  await userEvent.type(screen.getByLabelText(/Amount/), '1')
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/api/user/quota', {
      ids: [1, 2],
      mode: 'add',
      value: 500000,
    })
  )
  expect(await screen.findByText('Adjusted quota for 2 users')).toBeVisible()
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Batch Adjust Quota' })
    ).not.toBeInTheDocument()
  )
})

it('submits override mode and reports skipped users', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { updated: 1, skipped: 1, ids: [1] } },
  })
  renderWithProviders(
    <BatchUserQuotaDialog
      open
      onOpenChange={() => undefined}
      users={[alice, bob]}
      onSuccess={() => undefined}
    />
  )

  await userEvent.click(screen.getByRole('button', { name: 'Override' }))
  expect(screen.getByText(/Set the quota of 2 selected users to/)).toBeVisible()
  await userEvent.type(screen.getByLabelText(/Amount/), '2')
  await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/api/user/quota', {
      ids: [1, 2],
      mode: 'override',
      value: 1000000,
    })
  )
  expect(
    await screen.findByText('Adjusted quota for 1 users, skipped 1')
  ).toBeVisible()
})
