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
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Download, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  chatLinkRequiresApiKey,
  resolveChatUrl,
} from '@/features/chat/lib/chat-links'
import { buildCCSwitchImportUrl } from '@/features/keys/lib/cc-switch'

import {
  resolveQuickAccessTemplate,
  type ClientOption,
  type QuickAccessContext,
} from '../lib/clients'
import { getClientIcon } from './client-icon'

function getDownloadFileName(filePath: string): string {
  return filePath.split(/[\\/]/).at(-1) || 'config'
}

function downloadTextFile(fileName: string, value: string) {
  const blob = new Blob([value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}

function SnippetBlock(props: {
  title: string
  filePath?: string
  value: string
}) {
  const { t } = useTranslation()
  return (
    <div className='border-border/60 overflow-hidden rounded-lg border'>
      <div className='bg-muted/40 flex items-center justify-between gap-2 px-3 py-1.5'>
        <span className='truncate text-xs font-medium'>
          {props.title}
          {props.filePath ? (
            <span className='text-muted-foreground font-normal'>
              {' · '}
              {props.filePath}
            </span>
          ) : null}
        </span>
        <div className='flex items-center gap-0.5'>
          {props.filePath ? (
            <Button
              type='button'
              variant='ghost'
              size='icon'
              aria-label={t('Download configuration file')}
              title={t('Download configuration file')}
              onClick={() =>
                downloadTextFile(
                  getDownloadFileName(props.filePath ?? ''),
                  props.value
                )
              }
            >
              <Download className='size-4' aria-hidden='true' />
            </Button>
          ) : null}
          <CopyButton value={props.value} />
        </div>
      </div>
      <pre className='overflow-x-auto px-3 py-2 text-xs'>
        <code>{props.value}</code>
      </pre>
    </div>
  )
}

function BuiltinDetail(props: {
  client: ClientOption & { kind: 'builtin' }
  ctx: QuickAccessContext
  hasApiKey: boolean
}) {
  const { t } = useTranslation()
  const client = props.client.builtin
  const Icon = getClientIcon(props.client)
  const requiresModel = client.quickImport?.app === 'workbuddy'
  const hasModel = Boolean(props.ctx.model?.trim())
  const missingModel = requiresModel && !hasModel
  const quickImportDisabled = !props.hasApiKey || missingModel
  let quickImportWarning: string | null = null
  if (!props.hasApiKey) {
    quickImportWarning =
      'No enabled API key found. Create or enable one before importing.'
  } else if (missingModel) {
    quickImportWarning =
      'No available model found. Select a model before importing.'
  }

  const quickImportUrl = client.quickImport
    ? buildCCSwitchImportUrl({
        app: client.quickImport.app,
        name: client.quickImport.name,
        serverAddress: props.ctx.serverAddress,
        apiKey: props.ctx.apiKey,
        models: props.ctx.model ? { model: props.ctx.model } : {},
      })
    : null
  const showQuickImport =
    props.client.method === 'url-scheme' && Boolean(quickImportUrl)
  const showConfigFile = props.client.method === 'config-file'

  return (
    <div className='space-y-5'>
      <div className='space-y-2'>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
          <Icon className='size-5 shrink-0' aria-hidden='true' />
          <h2 className='text-lg font-semibold'>{client.name}</h2>
          <Button
            role='link'
            variant='link'
            size='sm'
            className='h-auto px-0'
            render={
              <a
                href={client.docsUrl}
                target='_blank'
                rel='noopener noreferrer'
              />
            }
          >
            {t('Documentation')}
            <ArrowUpRight className='size-3.5' aria-hidden='true' />
          </Button>
        </div>
        <p className='text-muted-foreground text-sm'>
          {t(client.descriptionKey)}
        </p>
      </div>

      {showQuickImport && quickImportUrl && client.quickImport ? (
        <>
          <Separator />
          <div className='space-y-2'>
            <h3 className='text-sm font-semibold'>{t('Quick import')}</h3>
            <p className='text-muted-foreground text-xs'>
              {t(
                'Import this service into CC Switch with your active API key in one click.'
              )}
            </p>
            <div className='flex flex-wrap items-center gap-2'>
              <Button
                size='sm'
                disabled={quickImportDisabled}
                onClick={() =>
                  window.open(quickImportUrl, '_blank', 'noopener')
                }
              >
                <ExternalLink className='size-4' aria-hidden='true' />
                {t('Open CC Switch')}
              </Button>
              <CopyButton
                value={quickImportUrl}
                variant='outline'
                size='sm'
                tooltip={t('Copy import link')}
              />
            </div>
            <SnippetBlock title={t('Import link')} value={quickImportUrl} />
            {quickImportWarning ? (
              <p className='text-destructive text-xs'>
                {t(quickImportWarning)}
              </p>
            ) : null}
          </div>
        </>
      ) : null}

      {client.installCommand ? (
        <>
          <Separator />
          <div className='space-y-2'>
            <h3 className='text-sm font-semibold'>{t('Install')}</h3>
            <SnippetBlock
              title={t('Install command')}
              value={client.installCommand}
            />
          </div>
        </>
      ) : null}

      {showConfigFile ? (
        <>
          <Separator />
          <div className='space-y-2'>
            <h3 className='text-sm font-semibold'>{t('Configuration')}</h3>
            <div className='space-y-3'>
              {client.snippets(props.ctx).map((snippet) => (
                <SnippetBlock
                  key={`${snippet.labelKey}:${snippet.filePath ?? ''}`}
                  title={t(snippet.labelKey)}
                  filePath={snippet.filePath}
                  value={snippet.value}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

function PresetDetail(props: {
  client: ClientOption & { kind: 'preset' }
  ctx: QuickAccessContext
  hasApiKey: boolean
}) {
  const { t } = useTranslation()
  const preset = props.client.preset
  const Icon = getClientIcon(props.client)
  const needsKey = chatLinkRequiresApiKey(preset.url)
  const disabled = needsKey && !props.hasApiKey
  const resolvedUrl = disabled
    ? ''
    : resolveChatUrl({
        template: preset.url,
        apiKey: needsKey ? props.ctx.apiKey : undefined,
        serverAddress: props.ctx.serverAddress,
      })

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
        <Icon className='size-5 shrink-0' aria-hidden='true' />
        <h2 className='text-lg font-semibold'>{preset.name}</h2>
      </div>
      <p className='text-muted-foreground text-sm'>
        {t(
          'This chat client was configured by your administrator. Open it below.'
        )}
      </p>

      {preset.type === 'web' ? (
        <Button
          size='sm'
          render={<Link to='/chat/$chatId' params={{ chatId: preset.id }} />}
        >
          <ExternalLink className='size-4' aria-hidden='true' />
          {t('Open in chat')}
        </Button>
      ) : (
        <div className='space-y-2'>
          <Button
            size='sm'
            disabled={disabled}
            onClick={() => {
              if (resolvedUrl) window.open(resolvedUrl, '_blank', 'noopener')
            }}
          >
            <ExternalLink className='size-4' aria-hidden='true' />
            {t('Open')}
          </Button>
          {disabled ? (
            <p className='text-destructive text-xs'>
              {t(
                'No enabled API key found. Create or enable one before opening this client.'
              )}
            </p>
          ) : (
            <SnippetBlock title={t('Generated link')} value={resolvedUrl} />
          )}
        </div>
      )}
    </div>
  )
}

function CustomDetail(props: {
  client: ClientOption & { kind: 'custom' }
  ctx: QuickAccessContext
  hasApiKey: boolean
}) {
  const { t } = useTranslation()
  const config = props.client.client
  const Icon = getClientIcon(props.client)
  const method = config.method

  if (method === 'config-file') {
    const resolvedContent = resolveQuickAccessTemplate(
      config.content ?? '',
      props.ctx,
      { encodeAddress: false }
    )
    return (
      <div className='space-y-4'>
        <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
          <Icon className='size-5 shrink-0' aria-hidden='true' />
          <h2 className='text-lg font-semibold'>{props.client.name}</h2>
        </div>
        <p className='text-muted-foreground text-sm'>
          {t('This client was configured by your administrator.')}
        </p>
        <div className='space-y-2'>
          <h3 className='text-sm font-semibold'>{t('Configuration')}</h3>
          <SnippetBlock
            title={t('Configuration File')}
            filePath={config.filePath}
            value={resolvedContent}
          />
        </div>
      </div>
    )
  }

  const template = config.url ?? ''
  const needsKey = chatLinkRequiresApiKey(template)
  const disabled = needsKey && !props.hasApiKey
  const resolvedUrl = disabled
    ? ''
    : resolveQuickAccessTemplate(template, props.ctx)

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
        <Icon className='size-5 shrink-0' aria-hidden='true' />
        <h2 className='text-lg font-semibold'>{props.client.name}</h2>
      </div>
      <p className='text-muted-foreground text-sm'>
        {t('This client was configured by your administrator.')}
      </p>
      <div className='space-y-2'>
        <Button
          size='sm'
          disabled={disabled}
          onClick={() => {
            if (resolvedUrl) window.open(resolvedUrl, '_blank', 'noopener')
          }}
        >
          <ExternalLink className='size-4' aria-hidden='true' />
          {t('Open')}
        </Button>
        {disabled ? (
          <p className='text-destructive text-xs'>
            {t(
              'No enabled API key found. Create or enable one before opening this client.'
            )}
          </p>
        ) : (
          <SnippetBlock title={t('Generated link')} value={resolvedUrl} />
        )}
      </div>
    </div>
  )
}

export function ClientDetail(props: {
  client: ClientOption
  ctx: QuickAccessContext
  hasApiKey: boolean
}) {
  if (props.client.kind === 'builtin') {
    return (
      <BuiltinDetail
        client={props.client}
        ctx={props.ctx}
        hasApiKey={props.hasApiKey}
      />
    )
  }
  if (props.client.kind === 'custom') {
    return (
      <CustomDetail
        client={props.client}
        ctx={props.ctx}
        hasApiKey={props.hasApiKey}
      />
    )
  }
  return (
    <PresetDetail
      client={props.client}
      ctx={props.ctx}
      hasApiKey={props.hasApiKey}
    />
  )
}
