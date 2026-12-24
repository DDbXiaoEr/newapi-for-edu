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
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { Wallet } from '../index'

const walletUser = {
  id: 1,
  username: 'alice',
  quota: 1000000,
  used_quota: 0,
  request_count: 0,
  aff_quota: 0,
  aff_history_quota: 0,
  aff_count: 0,
  group: 'default',
}

const topupInfo = {
  success: true,
  data: {
    enable_online_topup: false,
    enable_stripe_topup: false,
    pay_methods: '[]',
    min_topup: 1,
    stripe_min_topup: 1,
    amount_options: '[]',
    discount: '{}',
    payment_compliance_confirmed: true,
  },
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/user/self') {
      return { data: { success: true, data: walletUser } }
    }
    if (url === '/api/user/aff') {
      return { data: { success: true, data: 'aff-code' } }
    }
    if (url === '/api/user/topup/info') {
      return { data: topupInfo }
    }
    if (url.startsWith('/api/user/topup/self')) {
      return {
        data: { success: true, data: { items: [], total: 0, page: 1 } },
      }
    }
    if (url === '/api/subscription/plans') {
      return { data: { success: true, data: [] } }
    }
    if (url === '/api/subscription/self') {
      return { data: { success: true, data: null } }
    }
    throw new Error(`Unexpected GET ${url}`)
  })
})

async function waitForWalletLoaded() {
  await screen.findByText('$2')
}

afterEach(() => {
  vi.restoreAllMocks()
})

function renderWallet(status: Record<string, unknown>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], status)
  return render(
    <QueryClientProvider client={client}>
      <Wallet />
    </QueryClientProvider>
  )
}

describe('Wallet referral program visibility', () => {
  it('hides the referral program when external authentication is enabled', async () => {
    renderWallet({ ldap_login: true })

    await waitForWalletLoaded()
    expect(screen.queryByText('Referral Program')).not.toBeInTheDocument()
  })

  it('hides the referral program when CAS authentication is enabled', async () => {
    renderWallet({ cas_login: true })

    await waitForWalletLoaded()
    expect(screen.queryByText('Referral Program')).not.toBeInTheDocument()
  })

  it('shows the referral program when external authentication is disabled', async () => {
    renderWallet({ ldap_login: false, cas_login: false })

    await waitForWalletLoaded()
    expect(await screen.findByText('Referral Program')).toBeInTheDocument()
  })
})
