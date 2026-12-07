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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance, type i18n } from 'i18next'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { ShibbolethSection } from '../shibboleth-section'

const defaults = {
  'shibboleth.enabled': false,
  'shibboleth.display_name': 'Shibboleth',
  'shibboleth.user_id_header': 'Shib-uid',
  'shibboleth.username_header': '',
  'shibboleth.display_name_header': 'Shib-displayName',
  'shibboleth.email_header': 'Shib-mail',
  'shibboleth.group_header': '',
  'shibboleth.group': '',
  'shibboleth.identity_provider_header': 'Shib-Identity-Provider',
  'shibboleth.allowed_identity_providers': '',
  'shibboleth.access_attribute_header': '',
  'shibboleth.access_attribute_value': '',
  'shibboleth.trusted_proxies': '127.0.0.0/8,::1',
  'shibboleth.auto_register': true,
  'shibboleth.daily_quota': '0',
  'shibboleth.log_attribute_header': '',
  'shibboleth.group_assignment_rules': '[]',
}

let testI18n: i18n

function SectionPage() {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <ShibbolethSection defaultValues={defaults} />
      </SettingsPageProvider>
    </>
  )
}

function renderSection() {
  const root = createRootRoute()
  const route = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: SectionPage,
  })
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <I18nextProvider i18n={testI18n}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  )
}

beforeEach(async () => {
  testI18n = createInstance()
  await testI18n.init({
    lng: 'en',
    fallbackLng: 'en',
    resources: { en: { translation: {} }, zh },
    interpolation: { escapeValue: false },
  })
  localStorage.clear()
  vi.restoreAllMocks()
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: ['default', 'vip'] },
  })
  vi.spyOn(api, 'put').mockResolvedValue({
    data: { success: true, message: '' },
  })
})

describe('Shibboleth header mapping settings', () => {
  it('loads the saved header names into the editable mapping fields', async () => {
    renderSection()

    expect(
      await screen.findByRole('textbox', { name: 'Unique User ID Header' })
    ).toHaveValue('Shib-uid')
    expect(
      screen.getByRole('textbox', { name: 'Display Name Header' })
    ).toHaveValue('Shib-displayName')
    expect(screen.getByRole('textbox', { name: 'Email Header' })).toHaveValue(
      'Shib-mail'
    )
    expect(
      screen.getByRole('textbox', { name: 'Identity Provider Header' })
    ).toHaveValue('Shib-Identity-Provider')
  })

  it('persists a changed header mapping when the form is saved', async () => {
    const user = userEvent.setup()
    renderSection()

    const input = await screen.findByRole('textbox', {
      name: 'Email Header',
    })
    await user.clear(input)
    await user.type(input, 'mail')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith('/api/option/', {
        key: 'shibboleth.email_header',
        value: 'mail',
      })
    )
  })

  it('persists the daily quota and usage log attribute', async () => {
    const user = userEvent.setup()
    renderSection()

    const quotaInput = await screen.findByRole('spinbutton', {
      name: 'Daily Trial Quota',
    })
    await user.clear(quotaInput)
    await user.type(quotaInput, '500')
    const attributeInput = screen.getByRole('textbox', {
      name: 'Usage Log Attribute',
    })
    await user.type(attributeInput, 'Shib-affiliation')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith('/api/option/', {
        key: 'shibboleth.daily_quota',
        value: '500',
      })
    )
    expect(api.put).toHaveBeenCalledWith('/api/option/', {
      key: 'shibboleth.log_attribute_header',
      value: 'Shib-affiliation',
    })
  })

  it('persists the enable switch as a boolean option', async () => {
    const user = userEvent.setup()
    renderSection()

    await user.click(
      await screen.findByRole('switch', { name: 'Enable Shibboleth Login' })
    )
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith('/api/option/', {
        key: 'shibboleth.enabled',
        value: true,
      })
    )
  })
})
