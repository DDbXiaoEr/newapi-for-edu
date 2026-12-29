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
  act,
  cleanup,
  render,
  screen,
  within,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { STATUS_QUERY_KEY, type StatusData } from '@/lib/status-query'

import { ApiKeysPrimaryButtons } from '../api-keys-primary-buttons'
import { ApiKeysProvider } from '../api-keys-provider'

let client: QueryClient

beforeEach(() => {
  localStorage.clear()
  client = new QueryClient({
    defaultOptions: { queries: { enabled: false, retry: false } },
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  localStorage.clear()
})

function renderAddresses(status: StatusData) {
  client.setQueryData(STATUS_QUERY_KEY, status)
  return render(
    <QueryClientProvider client={client}>
      <ApiKeysProvider>
        <ApiKeysPrimaryButtons />
      </ApiKeysProvider>
    </QueryClientProvider>
  )
}

it('shows every configured address and copies only the chosen visible URL', async () => {
  const user = userEvent.setup()
  const writeText = vi.spyOn(navigator.clipboard, 'writeText')
  renderAddresses({
    server_address: 'https://console.example.com',
    api_info_enabled: true,
    api_info: [
      {
        route: 'Global',
        description: 'Worldwide access',
        url: 'https://api.example.com/v1',
        color: 'blue',
      },
      {
        route: 'Asia',
        description: 'Regional access',
        url: 'https://asia.example.com/gateway/v1/',
        color: 'green',
      },
    ],
  })

  await user.click(screen.getByRole('button', { name: 'API Addresses' }))
  const dialog = await screen.findByRole('dialog', { name: 'API Addresses' })
  const rows = within(dialog).getAllByRole('listitem')
  expect(rows).toHaveLength(6)
  expect(rows[0]).toHaveTextContent('Global')
  expect(rows[0]).toHaveTextContent('Worldwide access')
  expect(within(rows[0]).getByText('https://api.example.com/v1')).toBeVisible()
  expect(rows[1]).toHaveTextContent('Global · OpenAI Chat Completions')
  expect(
    within(rows[1]).getByText('https://api.example.com/v1/chat/completions')
  ).toBeVisible()
  expect(rows[2]).toHaveTextContent('Global · Quota Query')
  expect(
    within(rows[2]).getByText('https://api.example.com/api/usage/token/')
  ).toBeVisible()
  expect(rows[3]).toHaveTextContent('Asia')
  expect(rows[3]).toHaveTextContent('Regional access')
  expect(
    within(rows[3]).getByText('https://asia.example.com/gateway/v1/')
  ).toBeVisible()
  expect(rows[4]).toHaveTextContent('Asia · OpenAI Chat Completions')
  expect(
    within(rows[4]).getByText(
      'https://asia.example.com/gateway/v1/chat/completions'
    )
  ).toBeVisible()
  expect(rows[5]).toHaveTextContent('Asia · Quota Query')
  expect(
    within(rows[5]).getByText(
      'https://asia.example.com/gateway/api/usage/token/'
    )
  ).toBeVisible()
  expect(writeText).not.toHaveBeenCalled()

  await user.click(
    within(rows[3]).getByRole('button', {
      name: 'Copy API URL: https://asia.example.com/gateway/v1/',
    })
  )
  expect(writeText).toHaveBeenCalledWith('https://asia.example.com/gateway/v1/')
  expect(
    await within(rows[3]).findByRole('button', { name: 'Copied' })
  ).toBeVisible()
  expect(
    within(rows[0]).getByRole('button', {
      name: 'Copy API URL: https://api.example.com/v1',
    })
  ).toBeVisible()
})

it.each([
  {
    status: {
      api_info: [],
      server_address: 'https://gateway.example.com/proxy/',
    },
    label: 'Default API address',
    url: 'https://gateway.example.com/proxy/',
    fullUrl: 'https://gateway.example.com/proxy/v1/chat/completions',
    quotaUrl: 'https://gateway.example.com/proxy/api/usage/token/',
  },
  {
    status: { api_info: [] },
    label: 'Current domain',
    url: window.location.origin,
    fullUrl: `${window.location.origin}/v1/chat/completions`,
    quotaUrl: `${window.location.origin}/api/usage/token/`,
  },
  {
    status: {
      api_info_enabled: false,
      api_info: [
        {
          route: 'Hidden',
          description: 'Disabled address',
          url: 'https://hidden.example.com',
          color: 'blue',
        },
      ],
      server_address: 'https://gateway.example.com',
    },
    label: 'Default API address',
    url: 'https://gateway.example.com',
    fullUrl: 'https://gateway.example.com/v1/chat/completions',
    quotaUrl: 'https://gateway.example.com/api/usage/token/',
  },
])(
  'shows and copies the fallback $label, OpenAI URL, and quota query URL when no configured addresses are available',
  async ({ status, label, url, fullUrl, quotaUrl }) => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    renderAddresses(status)

    await user.tab()
    const trigger = screen.getByRole('button', { name: 'API Addresses' })
    expect(trigger).toHaveFocus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'API Addresses' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3)
    expect(within(dialog).getByText(label)).toBeVisible()
    expect(within(dialog).getByText(url)).toBeVisible()
    expect(within(dialog).getByText(fullUrl)).toBeVisible()
    expect(within(dialog).getByText(quotaUrl)).toBeVisible()
    const copy = within(dialog).getByRole('button', {
      name: `Copy API URL: ${url}`,
    })
    await waitFor(() => expect(copy).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(writeText).toHaveBeenCalledWith(url)
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
    )
    expect(trigger).toHaveFocus()
  }
)

it('keeps long addresses readable within the scrollable panel and updates when configuration changes', async () => {
  const user = userEvent.setup()
  const url =
    'https://regional-api-gateway.example.com/organization/production/openai-compatible/v1/'
  renderAddresses({
    api_info: [
      {
        route: 'Regional gateway',
        description: 'Regional production gateway',
        url,
        color: 'blue',
      },
    ],
  })
  await user.click(screen.getByRole('button', { name: 'API Addresses' }))
  const dialog = await screen.findByRole('dialog', { name: 'API Addresses' })
  expect(dialog).toHaveClass('max-w-[calc(100vw-2rem)]', 'overflow-y-auto')
  expect(within(dialog).getByText(url)).toHaveClass('break-all')
  expect(within(dialog).getByText(url)).not.toHaveClass('truncate')

  act(() => {
    client.setQueryData(STATUS_QUERY_KEY, {
      api_info: [
        {
          route: 'Replacement',
          description: 'Updated gateway',
          url: 'https://new.example.com',
          color: 'blue',
        },
      ],
    })
  })
  expect(
    await within(dialog).findByText('https://new.example.com')
  ).toBeVisible()
  expect(
    within(dialog).getByText('https://new.example.com/v1/chat/completions')
  ).toBeVisible()
  expect(
    within(dialog).getByText('https://new.example.com/api/usage/token/')
  ).toBeVisible()
  expect(
    within(dialog).queryByText(
      'https://regional-api-gateway.example.com/organization/production/openai-compatible/api/usage/token/'
    )
  ).not.toBeInTheDocument()
  expect(within(dialog).queryByText(url)).not.toBeInTheDocument()
  await user.click(
    within(dialog).getByRole('button', {
      name: 'Copy API URL: https://new.example.com',
    })
  )
  expect(await navigator.clipboard.readText()).toBe('https://new.example.com')
})

it('does not duplicate an address that already is the full OpenAI endpoint', async () => {
  const user = userEvent.setup()
  const url = 'https://api.example.com/v1/chat/completions'
  renderAddresses({
    api_info: [
      {
        route: 'Complete endpoint',
        description: 'Already full URL',
        url,
        color: 'blue',
      },
    ],
  })

  await user.click(screen.getByRole('button', { name: 'API Addresses' }))
  const dialog = await screen.findByRole('dialog', { name: 'API Addresses' })
  const rows = within(dialog).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(within(rows[0]).getByText(url)).toBeVisible()
  expect(rows[1]).toHaveTextContent('Complete endpoint · Quota Query')
  expect(
    within(rows[1]).getByText('https://api.example.com/api/usage/token/')
  ).toBeVisible()
})

it('appends the OpenAI Chat Completions and quota query paths when the base URL has no version segment', async () => {
  const user = userEvent.setup()
  renderAddresses({
    api_info: [
      {
        route: 'Gateway root',
        description: 'No version in base',
        url: 'https://api.example.com/gateway/',
        color: 'blue',
      },
    ],
  })

  await user.click(screen.getByRole('button', { name: 'API Addresses' }))
  const dialog = await screen.findByRole('dialog', { name: 'API Addresses' })
  expect(
    within(dialog).getByText(
      'https://api.example.com/gateway/v1/chat/completions'
    )
  ).toBeVisible()
  expect(
    within(dialog).getByText('https://api.example.com/gateway/api/usage/token/')
  ).toBeVisible()
})
