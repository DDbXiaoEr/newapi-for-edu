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
import { ArrowDown, ArrowUp, FileText, Link2, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table/static/static-data-table'
import { StaticRowActions } from '@/components/data-table/static/static-row-actions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useChatPresets } from '@/features/chat/hooks/use-chat-presets'
import { getBuiltinClientIcon } from '@/features/quick-access/components/client-icon'
import {
  BUILTIN_CLIENTS,
  buildQuickAccessEditorConfigs,
  createCustomClientId,
  isBuiltinClientId,
  QUICK_ACCESS_METHOD_OPTIONS,
  type QuickAccessClientConfig,
  type QuickAccessMethod,
} from '@/features/quick-access/lib/clients'

import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'
import {
  QuickAccessClientDialog,
  type CustomClientFormData,
} from './quick-access-client-dialog'

type QuickAccessSettingsSectionProps = {
  defaultValue: string
}

export function QuickAccessSettingsSection(
  props: QuickAccessSettingsSectionProps
) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const { chatPresets } = useChatPresets()
  const [clients, setClients] = useState<QuickAccessClientConfig[]>(() =>
    buildQuickAccessEditorConfigs(props.defaultValue)
  )
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingClient, setEditingClient] =
    useState<QuickAccessClientConfig | null>(null)

  useEffect(() => {
    setClients(buildQuickAccessEditorConfigs(props.defaultValue))
  }, [props.defaultValue])

  const quickAccessPresets = useMemo(
    () =>
      chatPresets.filter(
        (preset) =>
          preset.type !== 'fluent' &&
          preset.url.trim().toLowerCase() !== 'ccswitch'
      ),
    [chatPresets]
  )

  const updateClient = (
    id: string,
    patch: Partial<QuickAccessClientConfig>
  ) => {
    setClients((prev) =>
      prev.map((client) =>
        client.id === id ? { ...client, ...patch } : client
      )
    )
  }

  const moveClient = (id: string, direction: -1 | 1) => {
    setClients((prev) => {
      const index = prev.findIndex((client) => client.id === id)
      const target = index + direction
      if (index < 0 || target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  const handleDialogSave = (data: CustomClientFormData) => {
    const patch: Partial<QuickAccessClientConfig> = {
      name: data.name,
      method: data.method,
      url: data.method === 'url-scheme' ? data.url : undefined,
      filePath: data.method === 'config-file' ? data.filePath : undefined,
      content: data.method === 'config-file' ? data.content : undefined,
    }
    if (editingClient) {
      setClients((prev) =>
        prev.map((client) =>
          client.id === editingClient.id ? { ...client, ...patch } : client
        )
      )
    } else {
      setClients((prev) => [
        ...prev,
        {
          id: createCustomClientId(),
          enabled: true,
          method: data.method,
          ...patch,
        },
      ])
    }
    setEditingClient(null)
  }

  const handleDelete = (id: string) => {
    setClients((prev) => prev.filter((client) => client.id !== id))
  }

  const handleSave = async () => {
    try {
      await updateOption.mutateAsync({
        key: 'QuickAccessConfig',
        value: JSON.stringify(clients),
      })
    } catch {
      // The mutation already reports the failure.
    }
  }

  const methodItems = QUICK_ACCESS_METHOD_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }))

  const getClientLabel = (client: QuickAccessClientConfig) => {
    const builtin = BUILTIN_CLIENTS.find((item) => item.id === client.id)
    return builtin?.name ?? client.name ?? client.id
  }

  const getMethodLabel = (method: QuickAccessMethod) => {
    const option = QUICK_ACCESS_METHOD_OPTIONS.find(
      (item) => item.value === method
    )
    return t(option?.labelKey ?? 'URL Scheme')
  }

  return (
    <SettingsSection title={t('Quick Access')}>
      <SettingsPageFormActions
        onSave={handleSave}
        isSaving={updateOption.isPending}
        saveLabel='Save quick access settings'
      />
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <p className='text-muted-foreground text-sm'>
          {t(
            'Choose which clients appear on the Quick Access page and whether each client shows an import URL or configuration files.'
          )}
        </p>
        <Button
          type='button'
          size='sm'
          onClick={() => {
            setEditingClient(null)
            setDialogOpen(true)
          }}
        >
          <Plus className='size-4' aria-hidden='true' />
          {t('Add client')}
        </Button>
      </div>
      <StaticDataTable
        data={clients}
        getRowKey={(client) => client.id}
        columns={[
          {
            id: 'name',
            header: t('Client'),
            cellClassName: 'font-medium',
            cell: (client) => {
              const builtin = BUILTIN_CLIENTS.find(
                (item) => item.id === client.id
              )
              const label = getClientLabel(client)
              let Icon = Link2
              if (builtin) {
                Icon = getBuiltinClientIcon(client.id)
              } else if (client.method === 'config-file') {
                Icon = FileText
              }
              return (
                <span className='flex items-center gap-2'>
                  <Icon className='size-4' aria-hidden='true' />
                  {label}
                </span>
              )
            },
          },
          {
            id: 'order',
            header: t('Order'),
            cell: (client, index) => (
              <div className='flex items-center gap-1'>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='size-7'
                  aria-label={t('Move up')}
                  disabled={index === 0}
                  onClick={() => moveClient(client.id, -1)}
                >
                  <ArrowUp className='size-4' aria-hidden='true' />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='size-7'
                  aria-label={t('Move down')}
                  disabled={index === clients.length - 1}
                  onClick={() => moveClient(client.id, 1)}
                >
                  <ArrowDown className='size-4' aria-hidden='true' />
                </Button>
              </div>
            ),
          },
          {
            id: 'enabled',
            header: t('Enabled'),
            cell: (client) => (
              <Switch
                checked={client.enabled}
                aria-label={t('Enable {{client}}', {
                  client: getClientLabel(client),
                })}
                onCheckedChange={(checked) =>
                  updateClient(client.id, { enabled: checked })
                }
              />
            ),
          },
          {
            id: 'method',
            header: t('Access method'),
            cell: (client) => {
              const label = getClientLabel(client)
              if (!isBuiltinClientId(client.id)) {
                return (
                  <span className='text-sm'>
                    {getMethodLabel(client.method)}
                  </span>
                )
              }
              return (
                <Select
                  items={methodItems}
                  value={client.method}
                  onValueChange={(value) => {
                    if (value) {
                      updateClient(client.id, {
                        method: value as QuickAccessMethod,
                      })
                    }
                  }}
                >
                  <SelectTrigger
                    className='w-full sm:w-56'
                    aria-label={t('Access method for {{client}}', {
                      client: label,
                    })}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {methodItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )
            },
          },
          {
            id: 'actions',
            header: t('Actions'),
            className: 'text-right',
            cellClassName: 'text-right',
            cell: (client) => {
              if (isBuiltinClientId(client.id)) return null
              return (
                <StaticRowActions
                  editLabel={t('Edit')}
                  deleteLabel={t('Delete')}
                  menuLabel={t('Open menu')}
                  onEdit={() => {
                    setEditingClient(client)
                    setDialogOpen(true)
                  }}
                  onDelete={() => handleDelete(client.id)}
                />
              )
            },
          },
        ]}
      />

      <div className='space-y-2 rounded-lg border p-4'>
        <h3 className='text-sm font-medium'>{t('Chat preset clients')}</h3>
        <p className='text-muted-foreground text-xs'>
          {t(
            'Chat presets configured in Chat Presets also appear on the Quick Access page as URL Scheme clients.'
          )}
        </p>
        {quickAccessPresets.length > 0 ? (
          <div className='flex flex-wrap gap-2'>
            {quickAccessPresets.map((preset) => (
              <Badge key={preset.id} variant='secondary'>
                {preset.name}
              </Badge>
            ))}
          </div>
        ) : (
          <p className='text-muted-foreground text-xs'>
            {t('No chat presets configured')}
          </p>
        )}
      </div>

      <QuickAccessClientDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSave={handleDialogSave}
        editData={
          editingClient
            ? {
                name: editingClient.name ?? '',
                method: editingClient.method,
                url: editingClient.url ?? '',
                filePath: editingClient.filePath ?? '',
                content: editingClient.content ?? '',
              }
            : null
        }
      />
    </SettingsSection>
  )
}
