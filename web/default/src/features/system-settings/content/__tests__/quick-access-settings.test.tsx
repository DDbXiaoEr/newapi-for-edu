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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance, type i18n } from 'i18next'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { QuickAccessSettingsSection } from '../quick-access-settings-section'

const updateOptionMock = vi.hoisted(() => ({
  mutateAsync: vi.fn(async (_request: { key: string; value: string }) => ({
    success: true,
  })),
  isPending: false,
}))

vi.mock('@/features/system-settings/hooks/use-update-option', () => ({
  useUpdateOption: () => updateOptionMock,
}))

vi.mock('@/features/chat/hooks/use-chat-presets', () => ({
  useChatPresets: () => ({
    chatPresets: [
      {
        id: '0',
        name: 'Cherry Studio',
        url: 'cherrystudio://providers/api-keys?v=1&data={cherryConfig}',
        type: 'custom-protocol',
      },
    ],
    serverAddress: 'https://api.example.com',
  }),
}))

let testI18n: i18n

function Fixture(props: { defaultValue: string }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <I18nextProvider i18n={testI18n}>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <QuickAccessSettingsSection defaultValue={props.defaultValue} />
      </SettingsPageProvider>
    </I18nextProvider>
  )
}

beforeEach(async () => {
  updateOptionMock.mutateAsync.mockClear()
  testI18n = createInstance()
  await testI18n.init({
    lng: 'en',
    fallbackLng: 'en',
    resources: { en },
    interpolation: { escapeValue: false },
  })
})

describe('QuickAccessSettingsSection', () => {
  it('shows all built-in clients with URL Scheme selected by default', () => {
    render(<Fixture defaultValue='[]' />)

    expect(screen.getByText('OpenCode')).toBeVisible()
    expect(screen.getByText('Claude Code')).toBeVisible()
    expect(screen.getByText('Codex')).toBeVisible()
    expect(screen.getByText('WorkBuddy')).toBeVisible()
    expect(
      screen.getByRole('switch', { name: 'Enable OpenCode' })
    ).toBeChecked()
    expect(
      screen.getByRole('combobox', { name: 'Access method for OpenCode' })
    ).toHaveTextContent('URL Scheme')
    expect(screen.queryByText('Cherry Studio')).not.toBeInTheDocument()
    expect(screen.queryByText('Chat preset clients')).not.toBeInTheDocument()
  })

  it('saves enabled state and access method changes', async () => {
    render(<Fixture defaultValue='[]' />)

    await userEvent.click(screen.getByRole('switch', { name: 'Enable Codex' }))
    await userEvent.click(
      screen.getByRole('combobox', { name: 'Access method for OpenCode' })
    )
    await userEvent.click(
      await screen.findByRole('option', { name: 'Configuration File' })
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Save quick access settings' })
    )

    await waitFor(() =>
      expect(updateOptionMock.mutateAsync).toHaveBeenCalledTimes(1)
    )
    const request = updateOptionMock.mutateAsync.mock.calls[0][0]
    expect(request.key).toBe('QuickAccessConfig')
    expect(JSON.parse(request.value)).toEqual([
      { id: 'opencode', enabled: true, method: 'config-file' },
      { id: 'claude-code', enabled: true, method: 'url-scheme' },
      { id: 'codex', enabled: false, method: 'url-scheme' },
      { id: 'workbuddy', enabled: true, method: 'url-scheme' },
    ])
  })

  it('adds a custom url-scheme client and saves it', async () => {
    render(<Fixture defaultValue='[]' />)

    await userEvent.click(screen.getByRole('button', { name: 'Add client' }))
    await userEvent.type(screen.getByLabelText('Client name'), 'My Chat App')
    await userEvent.click(screen.getByLabelText('URL template'))
    await userEvent.paste('mychat://open?url={address}&key={key}')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('My Chat App')).toBeVisible()

    await userEvent.click(
      screen.getByRole('button', { name: 'Save quick access settings' })
    )
    await waitFor(() =>
      expect(updateOptionMock.mutateAsync).toHaveBeenCalledTimes(1)
    )
    const request = updateOptionMock.mutateAsync.mock.calls[0][0]
    const saved = JSON.parse(request.value) as Array<Record<string, unknown>>
    const custom = saved.find((client) => client.name === 'My Chat App')
    expect(custom).toMatchObject({
      name: 'My Chat App',
      enabled: true,
      method: 'url-scheme',
      url: 'mychat://open?url={address}&key={key}',
    })
    expect(String(custom?.id)).toMatch(/^custom:/)
  })

  it('deletes a custom config-file client and saves the list', async () => {
    const defaultValue = JSON.stringify([
      { id: 'opencode', enabled: true, method: 'url-scheme' },
      {
        id: 'custom:demo',
        name: 'Demo Client',
        enabled: true,
        method: 'config-file',
        filePath: '~/.demo/config.json',
        content: '{"key":"{key}"}',
      },
    ])
    render(<Fixture defaultValue={defaultValue} />)

    const row = screen.getByText('Demo Client').closest('tr')
    expect(row).not.toBeNull()
    await userEvent.click(
      within(row as HTMLTableRowElement).getByRole('button', {
        name: 'Open menu',
      })
    )
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Delete/ })
    )
    expect(screen.queryByText('Demo Client')).not.toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Save quick access settings' })
    )
    await waitFor(() =>
      expect(updateOptionMock.mutateAsync).toHaveBeenCalledTimes(1)
    )
    const request = updateOptionMock.mutateAsync.mock.calls[0][0]
    const saved = JSON.parse(request.value) as Array<{ id: string }>
    expect(saved.find((client) => client.id === 'custom:demo')).toBeUndefined()
  })

  it('saves the reordered client list', async () => {
    render(<Fixture defaultValue='[]' />)

    const claudeRow = screen.getByText('Claude Code').closest('tr')
    expect(claudeRow).not.toBeNull()
    await userEvent.click(
      within(claudeRow as HTMLTableRowElement).getByRole('button', {
        name: 'Move up',
      })
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Save quick access settings' })
    )

    await waitFor(() =>
      expect(updateOptionMock.mutateAsync).toHaveBeenCalledTimes(1)
    )
    const request = updateOptionMock.mutateAsync.mock.calls[0][0]
    expect(
      (JSON.parse(request.value) as Array<{ id: string }>).map(
        (client) => client.id
      )
    ).toEqual(['claude-code', 'opencode', 'codex', 'workbuddy'])
  })
})
