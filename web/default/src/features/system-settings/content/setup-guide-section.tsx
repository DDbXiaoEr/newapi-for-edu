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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table/static/static-data-table'
import { Switch } from '@/components/ui/switch'
import {
  normalizeSetupGuideApiConfigs,
  SETUP_GUIDE_APIS,
  type SetupGuideApiConfig,
  type SetupGuideApiId,
} from '@/features/dashboard/lib/setup-guide-apis'

import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'

type SetupGuideSectionProps = {
  data: string
}

export function SetupGuideSection(props: SetupGuideSectionProps) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const [configs, setConfigs] = useState<SetupGuideApiConfig[]>(() =>
    normalizeSetupGuideApiConfigs(props.data)
  )

  useEffect(() => {
    setConfigs(normalizeSetupGuideApiConfigs(props.data))
  }, [props.data])

  const definitionById = new Map(
    SETUP_GUIDE_APIS.map((api) => [api.id, api] as const)
  )

  const setEnabled = (id: SetupGuideApiId, enabled: boolean) => {
    setConfigs((prev) =>
      prev.map((config) => (config.id === id ? { ...config, enabled } : config))
    )
  }

  const handleSave = async () => {
    try {
      await updateOption.mutateAsync({
        key: 'console_setting.setup_guide_apis',
        value: JSON.stringify(configs),
      })
    } catch {
      // The mutation already reports the failure.
    }
  }

  return (
    <SettingsSection title={t('Setup guide')}>
      <SettingsPageFormActions
        onSave={handleSave}
        isSaving={updateOption.isPending}
        saveLabel='Save setup guide settings'
      />
      <p className='text-muted-foreground text-sm'>
        {t('Choose which API request examples are shown in the setup guide.')}
      </p>
      <StaticDataTable
        data={configs}
        getRowKey={(config) => config.id}
        columns={[
          {
            id: 'name',
            header: t('API'),
            cellClassName: 'font-medium',
            cell: (config) => {
              const definition = definitionById.get(config.id)
              return definition ? t(definition.titleKey) : config.id
            },
          },
          {
            id: 'description',
            header: t('Description'),
            cell: (config) => {
              const definition = definitionById.get(config.id)
              return definition ? t(definition.descriptionKey) : ''
            },
          },
          {
            id: 'enabled',
            header: t('Enabled'),
            cell: (config) => {
              const definition = definitionById.get(config.id)
              const label = definition ? t(definition.titleKey) : config.id
              return (
                <Switch
                  checked={config.enabled}
                  aria-label={t('Show {{api}} in setup guide', {
                    api: label,
                  })}
                  onCheckedChange={(checked) => setEnabled(config.id, checked)}
                />
              )
            },
          },
        ]}
      />
    </SettingsSection>
  )
}
