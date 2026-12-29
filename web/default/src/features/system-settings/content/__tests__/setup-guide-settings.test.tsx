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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance, type i18n } from 'i18next'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { SetupGuideSection } from '../setup-guide-section'

const updateOptionMock = vi.hoisted(() => ({
  mutateAsync: vi.fn(async (_request: { key: string; value: string }) => ({
    success: true,
  })),
  isPending: false,
}))

vi.mock('@/features/system-settings/hooks/use-update-option', () => ({
  useUpdateOption: () => updateOptionMock,
}))

let testI18n: i18n

function Fixture(props: { data: string }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <I18nextProvider i18n={testI18n}>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <SetupGuideSection data={props.data} />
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

describe('SetupGuideSection', () => {
  it('lists the supported APIs and enables all of them by default', () => {
    render(<Fixture data='' />)

    expect(screen.getByText('Model request')).toBeVisible()
    expect(screen.getByText('Daily API Key quota query')).toBeVisible()
    expect(screen.getByText('Model list')).toBeVisible()
    expect(
      screen.getByRole('switch', {
        name: 'Show Model request in setup guide',
      })
    ).toBeChecked()
    expect(
      screen.getByRole('switch', {
        name: 'Show Daily API Key quota query in setup guide',
      })
    ).toBeChecked()
    expect(
      screen.getByRole('switch', { name: 'Show Model list in setup guide' })
    ).toBeChecked()
  })

  it('saves the enabled state for each API example', async () => {
    render(<Fixture data='' />)

    await userEvent.click(
      screen.getByRole('switch', { name: 'Show Model list in setup guide' })
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Save setup guide settings' })
    )

    await waitFor(() =>
      expect(updateOptionMock.mutateAsync).toHaveBeenCalledTimes(1)
    )
    const request = updateOptionMock.mutateAsync.mock.calls[0][0]
    expect(request.key).toBe('console_setting.setup_guide_apis')
    expect(JSON.parse(request.value)).toEqual([
      { id: 'chat_completions', enabled: true },
      { id: 'quota_query', enabled: true },
      { id: 'models', enabled: false },
    ])
  })

  it('restores disabled states from stored settings', () => {
    render(
      <Fixture
        data={JSON.stringify([
          { id: 'chat_completions', enabled: false },
          { id: 'quota_query', enabled: true },
          { id: 'models', enabled: false },
        ])}
      />
    )

    expect(
      screen.getByRole('switch', {
        name: 'Show Model request in setup guide',
      })
    ).not.toBeChecked()
    expect(
      screen.getByRole('switch', {
        name: 'Show Daily API Key quota query in setup guide',
      })
    ).toBeChecked()
    expect(
      screen.getByRole('switch', { name: 'Show Model list in setup guide' })
    ).not.toBeChecked()
  })
})
