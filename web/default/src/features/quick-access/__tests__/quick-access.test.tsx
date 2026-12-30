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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance, type i18n } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { buildCCSwitchImportUrl } from '@/features/keys/lib/cc-switch'
import en from '@/i18n/locales/en.json'
import { useAuthStore } from '@/stores/auth-store'

import { ClientDetail } from '../components/client-detail'
import { QuickAccess } from '../index'
import { BUILTIN_CLIENTS, type ClientOption } from '../lib/clients'

vi.mock('@/features/chat/hooks/use-chat-presets', () => ({
  useChatPresets: () => ({
    chatPresets: [
      {
        id: '0',
        name: 'Cherry Studio',
        url: 'https://chat.example.com/?key={key}',
        type: 'custom-protocol',
      },
    ],
    serverAddress: 'https://api.example.com',
  }),
}))

const quickAccessConfigState = vi.hoisted(() => ({
  clients: undefined as unknown,
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({
    status: {
      success: true,
      quick_access_clients: quickAccessConfigState.clients,
    },
  }),
}))

const keyMocks = vi.hoisted(() => ({
  items: [
    {
      id: 1,
      name: 'Primary',
      key: 'primary***',
      status: 1,
    },
    {
      id: 2,
      name: 'Backup',
      key: 'backup***',
      status: 1,
    },
    {
      id: 3,
      name: 'Disabled',
      key: 'disabled***',
      status: 2,
    },
  ],
  fullKeys: new Map<number, string>([
    [1, 'primary-secret'],
    [2, 'backup-secret'],
    [3, 'disabled-secret'],
  ]),
}))

vi.mock('@/features/keys/api', () => ({
  getApiKeys: vi.fn(async () => ({
    success: true,
    data: {
      items: keyMocks.items,
      total: keyMocks.items.length,
      page: 1,
      page_size: 50,
    },
  })),
  fetchTokenKey: vi.fn(async (id: number) => ({
    success: true,
    data: { key: keyMocks.fullKeys.get(id) ?? '' },
  })),
}))

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getUserModels: vi.fn(async () => ({ success: true, data: ['gpt-4o'] })),
  }
})

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    Link: (props: { to: string; children?: React.ReactNode }) => (
      <a href={props.to}>{props.children}</a>
    ),
  }
})

let testI18n: i18n

function builtinOption(
  id: string,
  method: 'url-scheme' | 'config-file' = 'url-scheme'
): ClientOption & { kind: 'builtin' } {
  const builtin = BUILTIN_CLIENTS.find((client) => client.id === id)
  if (!builtin) throw new Error(`missing builtin ${id}`)
  return {
    id: `builtin:${id}`,
    name: builtin.name,
    kind: 'builtin',
    builtin,
    method,
  }
}

function resetKeyMocks() {
  keyMocks.items = [
    { id: 1, name: 'Primary', key: 'primary***', status: 1 },
    { id: 2, name: 'Backup', key: 'backup***', status: 1 },
    { id: 3, name: 'Disabled', key: 'disabled***', status: 2 },
  ]
}

beforeEach(async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'tester', role: 1 })
  resetKeyMocks()
  quickAccessConfigState.clients = undefined
  testI18n = createInstance()
  await testI18n.init({
    lng: 'en',
    fallbackLng: 'en',
    resources: { en },
    interpolation: { escapeValue: false },
  })
})

afterEach(() => {
  useAuthStore.getState().auth.reset()
})

describe('buildCCSwitchImportUrl', () => {
  it('appends /v1 for the codex endpoint and carries the api key', () => {
    const url = buildCCSwitchImportUrl({
      app: 'codex',
      name: 'New API (Codex)',
      serverAddress: 'https://api.example.com',
      apiKey: 'sk-test',
      models: { model: 'gpt-5' },
    })
    const parsed = new URL(url)
    expect(parsed.protocol).toBe('ccswitch:')
    expect(parsed.searchParams.get('app')).toBe('codex')
    expect(parsed.searchParams.get('endpoint')).toBe(
      'https://api.example.com/v1'
    )
    expect(parsed.searchParams.get('apiKey')).toBe('sk-test')
    expect(parsed.searchParams.get('model')).toBe('gpt-5')
  })

  it('appends /v1 for the opencode endpoint', () => {
    const url = buildCCSwitchImportUrl({
      app: 'opencode',
      name: 'New API (OpenCode)',
      serverAddress: 'https://api.example.com/',
      apiKey: 'sk-test',
      models: { model: 'gpt-4o' },
    })
    expect(new URL(url).searchParams.get('endpoint')).toBe(
      'https://api.example.com/v1'
    )
  })

  it('uses the full Chat Completions endpoint for WorkBuddy', () => {
    const url = buildCCSwitchImportUrl({
      app: 'workbuddy',
      name: 'New API (WorkBuddy)',
      serverAddress: 'https://api.example.com',
      apiKey: 'sk-test',
      models: { model: 'gpt-4o' },
    })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('endpoint')).toBe(
      'https://api.example.com/v1/chat/completions'
    )
    expect(parsed.searchParams.get('model')).toBe('gpt-4o')
  })

  it('uses the service root for claude', () => {
    const url = buildCCSwitchImportUrl({
      app: 'claude',
      name: 'New API (Claude Code)',
      serverAddress: 'https://api.example.com',
      apiKey: 'sk-test',
    })
    expect(new URL(url).searchParams.get('endpoint')).toBe(
      'https://api.example.com'
    )
  })
})

describe('ClientDetail', () => {
  const ctx = {
    serverAddress: 'https://api.example.com',
    apiKey: 'sk-active',
    model: 'gpt-4o',
  }

  it('shows the CC Switch import link and hides configuration files for OpenCode in url-scheme mode', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail client={builtinOption('opencode')} ctx={ctx} hasApiKey />
      </I18nextProvider>
    )

    expect(screen.getByRole('heading', { name: 'OpenCode' })).toBeVisible()
    expect(screen.getByText('Quick import')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open CC Switch' })).toBeEnabled()
    expect(screen.getByText(/ccswitch:\/\/v1\/import/)).toBeInTheDocument()
    expect(
      screen.queryByText(/~\/\.config\/opencode\/opencode\.json/)
    ).not.toBeInTheDocument()
    expect(screen.getAllByText(/sk-active/).length).toBeGreaterThan(0)
  })

  it('shows only the configuration file for OpenCode in config-file mode', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail
          client={builtinOption('opencode', 'config-file')}
          ctx={ctx}
          hasApiKey
        />
      </I18nextProvider>
    )

    expect(screen.queryByText('Quick import')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Open CC Switch' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/~\/\.config\/opencode\/opencode\.json/)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/https:\/\/api\.example\.com\/v1/)
    ).toBeInTheDocument()
  })

  it('uses the full Chat Completions path when the option is enabled', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail
          client={builtinOption('opencode', 'config-file')}
          ctx={{ ...ctx, useFullOpenAiPath: true }}
          hasApiKey
        />
      </I18nextProvider>
    )

    expect(
      screen.getByText(
        /"baseURL": "https:\/\/api\.example\.com\/v1\/chat\/completions"/
      )
    ).toBeInTheDocument()
  })

  it('offers one-click CC Switch import for Codex with the active key', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail client={builtinOption('codex')} ctx={ctx} hasApiKey />
      </I18nextProvider>
    )

    expect(screen.getByText('Quick import')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open CC Switch' })).toBeEnabled()
    expect(
      screen.queryByText(/~\/\.codex\/config\.toml/)
    ).not.toBeInTheDocument()
  })

  it('shows WorkBuddy import link without configuration files in url-scheme mode', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail client={builtinOption('workbuddy')} ctx={ctx} hasApiKey />
      </I18nextProvider>
    )

    expect(screen.getByRole('heading', { name: 'WorkBuddy' })).toBeVisible()
    expect(screen.getByText('Quick import')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open CC Switch' })).toBeEnabled()
    expect(
      screen.queryByText(/~\/\.workbuddy\/models\.json/)
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(
        /https%3A%2F%2Fapi\.example\.com%2Fv1%2Fchat%2Fcompletions/
      )
    ).toBeInTheDocument()
  })

  it('shows full-path models.json configuration for WorkBuddy in config-file mode', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail
          client={builtinOption('workbuddy', 'config-file')}
          ctx={ctx}
          hasApiKey
        />
      </I18nextProvider>
    )

    expect(screen.queryByText('Quick import')).not.toBeInTheDocument()
    expect(screen.getByText(/~\/\.workbuddy\/models\.json/)).toBeInTheDocument()
    expect(
      screen.getByText(
        /"url": "https:\/\/api\.example\.com\/v1\/chat\/completions"/
      )
    ).toBeInTheDocument()
  })

  it('disables WorkBuddy import when no model is available', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail
          client={builtinOption('workbuddy')}
          ctx={{ ...ctx, model: undefined }}
          hasApiKey
        />
      </I18nextProvider>
    )

    expect(
      screen.getByRole('button', { name: 'Open CC Switch' })
    ).toBeDisabled()
    expect(
      screen.getByText(
        'No available model found. Select a model before importing.'
      )
    ).toBeVisible()
  })

  it('disables quick import when no API key is available', () => {
    render(
      <I18nextProvider i18n={testI18n}>
        <ClientDetail
          client={builtinOption('claude-code')}
          ctx={{ ...ctx, apiKey: '' }}
          hasApiKey={false}
        />
      </I18nextProvider>
    )

    expect(
      screen.getByRole('button', { name: 'Open CC Switch' })
    ).toBeDisabled()
    expect(
      screen.getByText(
        'No enabled API key found. Create or enable one before importing.'
      )
    ).toBeVisible()
  })

  it('downloads the configuration file with its basename', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(
      URL,
      'createObjectURL'
    )
    const originalRevoke = Object.getOwnPropertyDescriptor(
      URL,
      'revokeObjectURL'
    )
    const createObjectURL = vi.fn(() => 'blob:config')
    const revokeObjectURL = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    })
    let downloadedFileName = ''
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedFileName = this.download
      })

    try {
      render(
        <I18nextProvider i18n={testI18n}>
          <ClientDetail
            client={builtinOption('opencode', 'config-file')}
            ctx={ctx}
            hasApiKey
          />
        </I18nextProvider>
      )
      await userEvent.click(
        screen.getByRole('button', { name: 'Download configuration file' })
      )
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:config')
      expect(downloadedFileName).toBe('opencode.json')
    } finally {
      if (originalCreate) {
        Object.defineProperty(URL, 'createObjectURL', originalCreate)
      } else {
        Reflect.deleteProperty(URL, 'createObjectURL')
      }
      if (originalRevoke) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevoke)
      } else {
        Reflect.deleteProperty(URL, 'revokeObjectURL')
      }
    }
  })
})

describe('QuickAccess page', () => {
  function renderPage() {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    return render(
      <I18nextProvider i18n={testI18n}>
        <QueryClientProvider client={client}>
          <QuickAccess />
        </QueryClientProvider>
      </I18nextProvider>
    )
  }

  it('lists built-in clients without showing chat presets on the Quick Access page', async () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Quick Access' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'OpenCode' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Claude Code' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Codex' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'WorkBuddy' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Cherry Studio' })
    ).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Codex' }))
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Codex' })).toBeVisible()
    )
    expect(screen.getByText('Quick import')).toBeVisible()
  })

  it('toggles generated OpenAI-compatible endpoints to the full API path', async () => {
    quickAccessConfigState.clients = [
      { id: 'opencode', enabled: true, method: 'config-file' },
    ]
    renderPage()

    expect(
      screen.getByText(/"baseURL": "https:\/\/api\.example\.com\/v1"/)
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('switch', { name: 'Use full OpenAI API path' })
    )

    await waitFor(() =>
      expect(
        screen.getByText(
          /"baseURL": "https:\/\/api\.example\.com\/v1\/chat\/completions"/
        )
      ).toBeInTheDocument()
    )
  })

  it('shows the API key selector whenever an enabled key exists', async () => {
    quickAccessConfigState.clients = [
      { id: 'opencode', enabled: true, method: 'config-file' },
    ]
    const view = renderPage()
    const select = await screen.findByRole('combobox', { name: 'API Key' })
    expect(select).toBeVisible()
    expect(
      await screen.findByText(/"apiKey": "sk-primary-secret"/)
    ).toBeInTheDocument()

    await userEvent.click(select)
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Primary · sk-primary***',
      'Backup · sk-backup***',
    ])
    expect(
      screen.queryByRole('option', { name: /Disabled/ })
    ).not.toBeInTheDocument()
    view.unmount()

    keyMocks.items = [
      { id: 1, name: 'Primary', key: 'primary***', status: 1 },
      { id: 3, name: 'Disabled', key: 'disabled***', status: 2 },
    ]
    renderPage()
    await waitFor(() =>
      expect(
        screen.getByText(/"apiKey": "sk-primary-secret"/)
      ).toBeInTheDocument()
    )
    expect(screen.getByRole('combobox', { name: 'API Key' })).toHaveTextContent(
      'Primary · sk-primary***'
    )
  })

  it('shows a create-key prompt when no enabled API key exists', async () => {
    keyMocks.items = [
      { id: 3, name: 'Disabled', key: 'disabled***', status: 2 },
    ]
    renderPage()

    expect(
      await screen.findByText(
        'No enabled API key found. Create or enable one before generating configurations.'
      )
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Go to API Keys' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: 'API Key' })
    ).not.toBeInTheDocument()
  })

  it('updates the generated configuration after selecting another API key', async () => {
    quickAccessConfigState.clients = [
      { id: 'opencode', enabled: true, method: 'config-file' },
    ]
    renderPage()
    expect(
      await screen.findByText(/"apiKey": "sk-primary-secret"/)
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('combobox', { name: 'API Key' }))
    await userEvent.click(await screen.findByRole('option', { name: /Backup/ }))

    await waitFor(() =>
      expect(
        screen.getByText(/"apiKey": "sk-backup-secret"/)
      ).toBeInTheDocument()
    )
    expect(
      screen.queryByText(/"apiKey": "sk-primary-secret"/)
    ).not.toBeInTheDocument()
  })

  it('renders custom url-scheme and config-file clients from the admin configuration', async () => {
    quickAccessConfigState.clients = [
      {
        id: 'custom:chat',
        name: 'My Chat App',
        enabled: true,
        method: 'url-scheme',
        url: 'mychat://open?url={address}&key={key}&model={model}',
      },
      {
        id: 'custom:file',
        name: 'My Tool',
        enabled: true,
        method: 'config-file',
        filePath: '~/.mytool/config.json',
        content:
          '{"baseUrl":"{openaiBaseUrl}","address":"{address}","key":"{key}"}',
      },
    ]
    renderPage()

    expect(screen.getByRole('button', { name: 'My Chat App' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'My Tool' })).toBeVisible()
    await waitFor(() =>
      expect(
        screen.getByText(
          'mychat://open?url=https%3A%2F%2Fapi.example.com&key=sk-primary-secret&model=gpt-4o'
        )
      ).toBeInTheDocument()
    )

    await userEvent.click(screen.getByRole('button', { name: 'My Tool' }))
    await waitFor(() =>
      expect(screen.getByText(/~\/\.mytool\/config\.json/)).toBeVisible()
    )
    expect(
      screen.getByText(
        /"baseUrl":"https:\/\/api\.example\.com\/v1","address":"https:\/\/api\.example\.com","key":"sk-primary-secret"/
      )
    ).toBeInTheDocument()
    expect(screen.queryByText('Quick import')).not.toBeInTheDocument()
  })

  it('reflects enabled clients and their access methods from the admin configuration', async () => {
    quickAccessConfigState.clients = [
      { id: 'claude-code', enabled: true, method: 'config-file' },
      { id: 'codex', enabled: false, method: 'url-scheme' },
    ]
    renderPage()

    expect(screen.getByRole('button', { name: 'Claude Code' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'OpenCode' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Codex' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'WorkBuddy' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Cherry Studio' })
    ).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Claude Code' }))
    await waitFor(() =>
      expect(screen.getByText(/~\/\.claude\/settings\.json/)).toBeVisible()
    )
    expect(screen.queryByText('Quick import')).not.toBeInTheDocument()
  })
})
