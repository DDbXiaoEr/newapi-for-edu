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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance, type i18n } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'

import { ModelGroupSelector } from '../../model-group-selector'

let testI18n: i18n

beforeEach(async () => {
  testI18n = createInstance()
  await testI18n.init({
    lng: 'en',
    fallbackLng: 'en',
    resources: { en },
    interpolation: { escapeValue: false },
  })
})

function renderSelector(showGroupSelector: boolean) {
  return render(
    <I18nextProvider i18n={testI18n}>
      <ModelGroupSelector
        selectedModel='gpt-4o'
        models={[
          { label: 'gpt-4o', value: 'gpt-4o' },
          { label: 'claude-3-7', value: 'claude-3-7' },
        ]}
        onModelChange={vi.fn()}
        selectedGroup='default'
        groups={[{ label: 'default', value: 'default', ratio: 1 }]}
        onGroupChange={vi.fn()}
        showGroupSelector={showGroupSelector}
      />
    </I18nextProvider>
  )
}

describe('ModelGroupSelector group visibility', () => {
  it('hides the group badge and group column when group selector is disabled', async () => {
    renderSelector(false)

    const trigger = screen.getByRole('combobox')
    expect(trigger).toHaveTextContent('gpt-4o')
    expect(trigger).not.toHaveTextContent('default')

    await userEvent.click(trigger)

    expect(await screen.findByText('claude-3-7')).toBeVisible()
    expect(screen.queryByText('Model Group')).not.toBeInTheDocument()
  })

  it('shows the group column when group selector is enabled', async () => {
    renderSelector(true)

    await userEvent.click(screen.getByRole('combobox'))

    expect(await screen.findByText('Model Group')).toBeVisible()
    expect(screen.getByRole('button', { name: /default/ })).toBeVisible()
  })
})
