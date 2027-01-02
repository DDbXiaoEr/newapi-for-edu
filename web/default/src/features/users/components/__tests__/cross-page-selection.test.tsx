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
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster, toast } from 'sonner'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { PageFooterProvider } from '@/components/layout/components/page-footer'
import { TooltipProvider } from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { Route as UsersRoute } from '@/routes/_authenticated/users/index'
import { useAuthStore } from '@/stores/auth-store'

import { UsersProvider } from '../users-provider'
import { UsersTable } from '../users-table'

const clients: QueryClient[] = []

const pageUsers = {
  1: [
    {
      id: 1,
      username: 'alice',
      display_name: '',
      role: 1,
      status: 1,
      quota: 0,
      used_quota: 0,
      request_count: 0,
      group: 'default',
    },
  ],
  2: [
    {
      id: 2,
      username: 'bob',
      display_name: '',
      role: 1,
      status: 1,
      quota: 0,
      used_quota: 0,
      request_count: 0,
      group: 'default',
    },
  ],
} as const

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  localStorage.clear()
  useAuthStore.getState().auth.setUser({ id: 1, username: 'admin', role: 100 })
})

afterEach(() => {
  toast.dismiss()
  clients.splice(0).forEach((client) => client.clear())
  localStorage.clear()
  useAuthStore.getState().auth.reset()
  document
    .querySelectorAll('[data-test-page-footer]')
    .forEach((node) => node.remove())
})

async function renderUsers() {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/api/group/') {
      return { data: { success: true, data: ['default'] } }
    }
    const page = Number(
      (config?.params as { p?: number } | undefined)?.p ?? 1
    ) as keyof typeof pageUsers
    return {
      data: {
        success: true,
        data: {
          items: pageUsers[page] ?? [],
          total: 40,
        },
      },
    }
  })
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const users = createRoute({
    getParentRoute: () => auth,
    path: 'users/',
    validateSearch: UsersRoute.options.validateSearch,
    component: () => (
      <TooltipProvider>
        <UsersProvider>
          <UsersTable />
        </UsersProvider>
      </TooltipProvider>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([users])]),
    history: createMemoryHistory({ initialEntries: ['/users/'] }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  await router.load()
  const footer = document.createElement('div')
  footer.setAttribute('data-test-page-footer', '')
  document.body.appendChild(footer)
  render(
    <QueryClientProvider client={client}>
      <PageFooterProvider container={footer}>
        <RouterProvider router={router} />
      </PageFooterProvider>
      <Toaster />
    </QueryClientProvider>
  )
  await screen.findByText('alice')
}

function getRowCheckbox(username: string) {
  const row = screen.getByText(username).closest('tr')
  expect(row).not.toBeNull()
  return within(row as HTMLTableRowElement).getByRole('checkbox')
}

it('keeps selected users across pages and submits all of them to batch quota adjustment', async () => {
  const user = userEvent.setup()
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { updated: 2, skipped: 0, ids: [1, 2] } },
  })
  await renderUsers()

  await user.click(getRowCheckbox('alice'))
  expect(screen.getByLabelText('1 selected')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Go to next page' }))
  await screen.findByText('bob')
  expect(getRowCheckbox('bob')).not.toBeChecked()
  expect(screen.getByLabelText('1 selected')).toBeVisible()

  await user.click(getRowCheckbox('bob'))
  expect(screen.getByLabelText('2 selected')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Go to previous page' }))
  await screen.findByText('alice')
  expect(getRowCheckbox('alice')).toBeChecked()
  expect(screen.getByLabelText('2 selected')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Batch Adjust Quota' }))
  expect(
    await screen.findByRole('dialog', { name: 'Batch Adjust Quota' })
  ).toBeVisible()
  expect(screen.getByText(/each of the 2 selected users/)).toBeVisible()

  await user.type(screen.getByLabelText(/Amount/), '1')
  await user.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/api/user/quota', {
      ids: [1, 2],
      mode: 'add',
      value: 500000,
    })
  )
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Batch Adjust Quota' })
    ).not.toBeInTheDocument()
  )
  await waitFor(() =>
    expect(screen.queryByLabelText('2 selected')).not.toBeInTheDocument()
  )
  expect(getRowCheckbox('alice')).not.toBeChecked()
})
