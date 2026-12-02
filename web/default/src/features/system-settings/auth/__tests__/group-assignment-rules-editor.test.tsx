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
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'

import {
  editorValueFromRules,
  stringifyGroupAssignmentEditorValue,
  type GroupAssignmentEditorValue,
} from '../group-assignment-rules'
import { GroupAssignmentRulesEditor } from '../group-assignment-rules-editor'

let testI18n: i18n

function renderEditor(
  initialValue: GroupAssignmentEditorValue,
  onChange?: (value: GroupAssignmentEditorValue) => void
) {
  function Fixture() {
    const [client] = useState(
      () =>
        new QueryClient({
          defaultOptions: { queries: { retry: false } },
        })
    )
    const [value, setValue] = useState(initialValue)
    return (
      <I18nextProvider i18n={testI18n}>
        <QueryClientProvider client={client}>
          <GroupAssignmentRulesEditor
            value={value}
            onChange={(next) => {
              setValue(next)
              onChange?.(next)
            }}
          />
        </QueryClientProvider>
      </I18nextProvider>
    )
  }
  return render(<Fixture />)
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
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: ['default', 'vip'] },
  })
})

describe('GroupAssignmentRulesEditor filter attribute', () => {
  it('renders the saved attribute as an editable text field prefilled with the stored value', async () => {
    renderEditor(editorValueFromRules('uid|^stu-|student'))

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Filter attribute' }))
        .toHaveValue('uid')
    )
    expect(screen.getByText('Condition 1')).toBeInTheDocument()
  })

  it('propagates a manually typed attribute name and keeps existing rules when serializing', async () => {
    const saved = editorValueFromRules('uid|^stu-|student')
    const handleChange = vi.fn()
    const user = userEvent.setup()
    renderEditor(saved, handleChange)

    const input = screen.getByRole('textbox', { name: 'Filter attribute' })
    await user.clear(input)
    await user.type(input, 'eduPersonAffiliation')
    expect(input).toHaveValue('eduPersonAffiliation')

    const lastValue = handleChange.mock.calls.at(-1)?.[0]
    if (!lastValue) {
      throw new Error('onChange was not called')
    }
    expect(lastValue.attribute).toBe('eduPersonAffiliation')
    expect(JSON.parse(stringifyGroupAssignmentEditorValue(lastValue))).toEqual(
      [
        {
          attribute: 'eduPersonAffiliation',
          pattern: '^stu-',
          group: 'student',
        },
      ]
    )
  })

  it('associates the translated Chinese label with the attribute input', async () => {
    await testI18n.changeLanguage('zh')
    renderEditor(editorValueFromRules('uid|^stu-|student'))

    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: '过滤属性' })
      ).toHaveValue('uid')
    )
  })
})
