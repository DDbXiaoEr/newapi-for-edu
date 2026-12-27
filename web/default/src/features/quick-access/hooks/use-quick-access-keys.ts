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
import { useQuery } from '@tanstack/react-query'
import { t } from 'i18next'
import { useMemo, useState } from 'react'

import { fetchTokenKey, getApiKeys } from '@/features/keys/api'
import { API_KEY_STATUS } from '@/features/keys/constants'
import {
  createServerError,
  requireServerSuccess,
} from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

export type QuickAccessKeyOption = {
  id: number
  label: string
}

export function useQuickAccessKeys() {
  const userId = useAuthStore((state) => state.auth.user?.id)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const keysQuery = useQuery({
    queryKey: ['quick-access-keys', userId],
    queryFn: async () => {
      const result = await getApiKeys({ p: 1, size: 50 })
      if (!result.success) {
        throw createServerError(result, t('Failed to load API keys'))
      }
      return (result.data?.items ?? []).filter(
        (item) => item.status === API_KEY_STATUS.ENABLED
      )
    },
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    meta: { errorToast: false },
  })

  const keyOptions = useMemo<QuickAccessKeyOption[]>(
    () =>
      (keysQuery.data ?? []).map((item) => ({
        id: item.id,
        label: `${item.name?.trim() || `API Key ${item.id}`} · sk-${item.key}`,
      })),
    [keysQuery.data]
  )

  const selectedKey =
    keyOptions.find((option) => option.id === selectedId) ?? keyOptions[0]

  const keyQuery = useQuery({
    queryKey: ['quick-access-key', selectedKey?.id],
    queryFn: async () => {
      if (!selectedKey) return ''
      const result = await fetchTokenKey(selectedKey.id)
      const response = requireServerSuccess(result)
      const rawKey = response.data?.key?.trim() ?? ''
      if (!result.success || !rawKey) {
        throw createServerError(result, t('Failed to load API keys'))
      }
      return rawKey.startsWith('sk-') ? rawKey : `sk-${rawKey}`
    },
    enabled: Boolean(selectedKey?.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    meta: { errorToast: false },
  })

  return {
    keyOptions,
    selectedKeyId: selectedKey?.id ?? null,
    selectKey: setSelectedId,
    apiKey: keyQuery.data ?? '',
    isLoading: keysQuery.isLoading || keyQuery.isLoading,
  }
}
