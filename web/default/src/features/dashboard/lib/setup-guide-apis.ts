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

export const SETUP_GUIDE_APIS = [
  {
    id: 'chat_completions',
    titleKey: 'Model request',
    descriptionKey: 'Send a chat completion request',
  },
  {
    id: 'quota_query',
    titleKey: 'Daily API Key quota query',
    descriptionKey: "Query today's remaining quota for the API key",
  },
  {
    id: 'models',
    titleKey: 'Model list',
    descriptionKey: 'List models available to the current API key',
  },
] as const

export type SetupGuideApiId = (typeof SETUP_GUIDE_APIS)[number]['id']

export type SetupGuideApiConfig = {
  id: SetupGuideApiId
  enabled: boolean
}

export function isSetupGuideApiId(value: unknown): value is SetupGuideApiId {
  return SETUP_GUIDE_APIS.some((api) => api.id === value)
}

export function getDefaultSetupGuideApiConfigs(): SetupGuideApiConfig[] {
  return SETUP_GUIDE_APIS.map((api) => ({ id: api.id, enabled: true }))
}

export function normalizeSetupGuideApiConfigs(
  value: unknown
): SetupGuideApiConfig[] {
  let parsed = value
  if (typeof value === 'string') {
    if (!value.trim()) return getDefaultSetupGuideApiConfigs()
    try {
      parsed = JSON.parse(value)
    } catch {
      return getDefaultSetupGuideApiConfigs()
    }
  }
  if (!Array.isArray(parsed)) return getDefaultSetupGuideApiConfigs()

  const enabledById = new Map<SetupGuideApiId, boolean>()
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    if (isSetupGuideApiId(record.id) && typeof record.enabled === 'boolean') {
      enabledById.set(record.id, record.enabled)
    }
  }
  return SETUP_GUIDE_APIS.map((api) => ({
    id: api.id,
    enabled: enabledById.get(api.id) ?? false,
  }))
}

export function getEnabledSetupGuideApiIds(value: unknown): SetupGuideApiId[] {
  return normalizeSetupGuideApiConfigs(value)
    .filter((api) => api.enabled)
    .map((api) => api.id)
}
