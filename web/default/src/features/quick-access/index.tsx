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
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { useChatPresets } from '@/features/chat/hooks/use-chat-presets'
import { getUserModels } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import { ClientDetail } from './components/client-detail'
import { getClientIcon } from './components/client-icon'
import { useQuickAccessConfig } from './hooks/use-quick-access-config'
import { useQuickAccessKeys } from './hooks/use-quick-access-keys'
import {
  BUILTIN_CLIENTS,
  type ClientOption,
  type QuickAccessContext,
} from './lib/clients'

export function QuickAccess() {
  const { t } = useTranslation()
  const { chatPresets, serverAddress } = useChatPresets()
  const clientConfigs = useQuickAccessConfig()
  const {
    keyOptions,
    selectedKeyId,
    selectKey,
    apiKey: activeKey,
    isLoading: keysLoading,
  } = useQuickAccessKeys()
  const { data: modelsData } = useQuery({
    queryKey: ['user-models-quick-access'],
    queryFn: async () => requireServerSuccess(await getUserModels()),
    staleTime: 5 * 60 * 1000,
  })

  const clients = useMemo<ClientOption[]>(() => {
    const configured: ClientOption[] = clientConfigs
      .filter((config) => config.enabled)
      .map((config): ClientOption | null => {
        const builtin = BUILTIN_CLIENTS.find(
          (client) => client.id === config.id
        )
        if (builtin) {
          return {
            id: `builtin:${builtin.id}`,
            name: builtin.name,
            kind: 'builtin',
            builtin,
            method: config.method,
          }
        }
        if (config.id.startsWith('custom:') && config.name) {
          return {
            id: config.id,
            name: config.name,
            kind: 'custom',
            client: config,
          }
        }
        return null
      })
      .filter((client) => client !== null)
    const presets: ClientOption[] = chatPresets
      .filter(
        (preset) =>
          preset.type !== 'fluent' &&
          preset.url.trim().toLowerCase() !== 'ccswitch'
      )
      .map((preset) => ({
        id: `preset:${preset.id}`,
        name: preset.name,
        kind: 'preset',
        preset,
      }))
    return [...configured, ...presets]
  }, [chatPresets, clientConfigs])

  const [selectedId, setSelectedId] = useState('builtin:opencode')
  const [useFullOpenAiPath, setUseFullOpenAiPath] = useState(false)
  const selected =
    clients.find((client) => client.id === selectedId) ?? clients[0] ?? null

  const selectedKeyValue =
    keyOptions.find((option) => option.id === selectedKeyId) ?? keyOptions[0]
  const showKeySelector = keyOptions.length > 0
  const showNoKeyNotice = keyOptions.length === 0 && !keysLoading

  const apiKey = activeKey.trim()
  const ctx: QuickAccessContext = {
    serverAddress,
    apiKey,
    model: modelsData?.data?.[0],
    useFullOpenAiPath,
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('Quick Access')}</SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='mx-auto flex w-full max-w-5xl flex-col gap-6'>
          <p className='text-muted-foreground text-sm'>
            {t(
              'Connect developer tools and chat clients to this service. Pick a client to see how to set it up.'
            )}
          </p>

          {showKeySelector ? (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4'>
              <div className='space-y-1'>
                <Label
                  htmlFor='quick-access-api-key'
                  className='text-sm font-medium'
                >
                  {t('API Key')}
                </Label>
                <p className='text-muted-foreground text-xs'>
                  {t(
                    'Choose which API key to use in the generated configurations.'
                  )}
                </p>
              </div>
              <Select
                items={keyOptions.map((option) => ({
                  value: String(option.id),
                  label: option.label,
                }))}
                value={
                  selectedKeyValue ? String(selectedKeyValue.id) : undefined
                }
                onValueChange={(value) => {
                  if (value != null) selectKey(Number(value))
                }}
              >
                <SelectTrigger
                  id='quick-access-api-key'
                  className='w-full sm:w-64'
                  aria-label={t('API Key')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {keyOptions.map((option) => (
                      <SelectItem key={option.id} value={String(option.id)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {showNoKeyNotice ? (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4'>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'No enabled API key found. Create or enable one before generating configurations.'
                )}
              </p>
              <Button size='sm' variant='outline' render={<Link to='/keys' />}>
                {t('Go to API Keys')}
              </Button>
            </div>
          ) : null}

          <div className='flex items-start justify-between gap-4 rounded-lg border p-4'>
            <div className='space-y-1'>
              <Label
                htmlFor='quick-access-full-openai-path'
                className='text-sm font-medium'
              >
                {t('Use full OpenAI API path')}
              </Label>
              <p className='text-muted-foreground text-xs'>
                {t(
                  'Generate /v1/chat/completions instead of /v1 for OpenAI-compatible clients that do not append the path automatically.'
                )}
              </p>
            </div>
            <Switch
              id='quick-access-full-openai-path'
              checked={useFullOpenAiPath}
              onCheckedChange={setUseFullOpenAiPath}
              aria-label={t('Use full OpenAI API path')}
            />
          </div>

          <div>
            <h2 className='text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase'>
              {t('Clients')}
            </h2>
            <div className='flex flex-wrap gap-2'>
              {clients.map((client) => {
                const Icon = getClientIcon(client)
                const active = client.id === selected?.id
                return (
                  <Button
                    key={client.id}
                    variant={active ? 'default' : 'outline'}
                    size='sm'
                    aria-pressed={active}
                    onClick={() => setSelectedId(client.id)}
                  >
                    <Icon className='size-4' aria-hidden='true' />
                    {client.name}
                  </Button>
                )
              })}
            </div>
          </div>

          <Separator />

          {selected ? (
            <ClientDetail
              client={selected}
              ctx={ctx}
              hasApiKey={Boolean(apiKey)}
            />
          ) : (
            <p className='text-muted-foreground text-sm'>
              {t(
                'No clients are enabled. Contact your administrator to configure Quick Access.'
              )}
            </p>
          )}
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
