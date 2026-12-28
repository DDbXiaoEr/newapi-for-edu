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
import { resolveChatUrl, type ChatPreset } from '@/features/chat/lib/chat-links'
import type { CCSwitchApp } from '@/features/keys/lib/cc-switch'

export type QuickAccessContext = {
  serverAddress: string
  /** Active API key, or the `sk-...` placeholder when none is available. */
  apiKey: string
  /** First available model, used to seed ready-to-use configuration. */
  model?: string
  /** Emit `/v1/chat/completions` instead of `/v1` for OpenAI-compatible clients. */
  useFullOpenAiPath?: boolean
}

export type ConfigSnippet = {
  /** i18n key describing what the snippet configures. */
  labelKey: string
  /** Optional human-readable file path shown next to the label. */
  filePath?: string
  language: 'bash' | 'json' | 'toml' | 'text'
  value: string
}

export type BuiltinClient = {
  id: string
  name: string
  descriptionKey: string
  docsUrl: string
  installCommand?: string
  /** Clients that expose a CC Switch one-click import deeplink. */
  quickImport?: { app: CCSwitchApp; name: string }
  snippets: (ctx: QuickAccessContext) => ConfigSnippet[]
}

export type QuickAccessMethod = 'url-scheme' | 'config-file'

export type QuickAccessClientConfig = {
  id: string
  name?: string
  enabled: boolean
  method: QuickAccessMethod
  url?: string
  filePath?: string
  content?: string
}

export type ClientOption =
  | {
      id: string
      name: string
      kind: 'builtin'
      builtin: BuiltinClient
      method: QuickAccessMethod
    }
  | {
      id: string
      name: string
      kind: 'custom'
      client: QuickAccessClientConfig
    }
  | { id: string; name: string; kind: 'preset'; preset: ChatPreset }

export const QUICK_ACCESS_METHOD_OPTIONS = [
  { value: 'url-scheme', labelKey: 'URL Scheme' },
  { value: 'config-file', labelKey: 'Configuration File' },
] as const satisfies ReadonlyArray<{
  value: QuickAccessMethod
  labelKey: string
}>

const FALLBACK_API_KEY = 'sk-...'
const FALLBACK_MODEL = 'your-model'

function apiKeyOf(ctx: QuickAccessContext): string {
  return ctx.apiKey.trim() || FALLBACK_API_KEY
}

function modelOf(ctx: QuickAccessContext): string {
  return ctx.model?.trim() || FALLBACK_MODEL
}

function serverRoot(serverAddress: string): string {
  return serverAddress.replace(/\/+$/, '')
}

/**
 * OpenAI-compatible base URL. When the full-path option is enabled, append the
 * Chat Completions path for clients that do not complete it automatically.
 */
export function getOpenAiBaseUrl(
  ctx: Pick<QuickAccessContext, 'serverAddress' | 'useFullOpenAiPath'>
): string {
  const baseUrl = `${serverRoot(ctx.serverAddress)}/v1`
  return ctx.useFullOpenAiPath ? `${baseUrl}/chat/completions` : baseUrl
}

export function getOpenAiChatCompletionsUrl(serverAddress: string): string {
  return `${serverRoot(serverAddress)}/v1/chat/completions`
}

function openCodeConfig(ctx: QuickAccessContext): string {
  return JSON.stringify(
    {
      $schema: 'https://opencode.ai/config.json',
      provider: {
        'new-api': {
          npm: '@ai-sdk/openai-compatible',
          name: 'New API',
          options: {
            baseURL: getOpenAiBaseUrl(ctx),
            apiKey: apiKeyOf(ctx),
          },
          models: {
            [modelOf(ctx)]: {},
          },
        },
      },
    },
    null,
    2
  )
}

function claudeSettings(ctx: QuickAccessContext): string {
  return JSON.stringify(
    {
      env: {
        ANTHROPIC_BASE_URL: ctx.serverAddress,
        ANTHROPIC_AUTH_TOKEN: apiKeyOf(ctx),
      },
    },
    null,
    2
  )
}

function codexConfig(ctx: QuickAccessContext): string {
  return [
    `model = "${modelOf(ctx)}"`,
    'model_provider = "new-api"',
    '',
    '[model_providers.new-api]',
    'name = "New API"',
    `base_url = "${getOpenAiBaseUrl(ctx)}"`,
    'env_key = "NEW_API_KEY"',
  ].join('\n')
}

function workBuddyModelsConfig(ctx: QuickAccessContext): string {
  const model = modelOf(ctx)
  return JSON.stringify(
    {
      models: [
        {
          id: model,
          name: model,
          vendor: 'Custom',
          apiKey: apiKeyOf(ctx),
          url: getOpenAiChatCompletionsUrl(ctx.serverAddress),
          supportsToolCall: true,
          supportsImages: false,
        },
      ],
      availableModels: [model],
    },
    null,
    2
  )
}

function workBuddyManualConfig(ctx: QuickAccessContext): string {
  return [
    `Base URL: ${getOpenAiBaseUrl(ctx)}`,
    `API Key: ${apiKeyOf(ctx)}`,
    `Model: ${modelOf(ctx)}`,
  ].join('\n')
}

export function isBuiltinClientId(id: string): boolean {
  return BUILTIN_CLIENTS.some((client) => client.id === id)
}

export function createCustomClientId(): string {
  const random = Math.random().toString(36).slice(2, 8)
  return `custom:${Date.now().toString(36)}-${random}`
}

function normalizedApiKeyOf(ctx: QuickAccessContext): string {
  const trimmed = ctx.apiKey.trim()
  if (!trimmed) return FALLBACK_API_KEY
  return trimmed.startsWith('sk-') ? trimmed : `sk-${trimmed}`
}

export function resolveQuickAccessTemplate(
  template: string,
  ctx: QuickAccessContext,
  options?: { encodeAddress?: boolean }
): string {
  let source = template
  if (options?.encodeAddress === false) {
    source = source
      .split('{address}')
      .join(serverRoot(ctx.serverAddress))
      .split('{key}')
      .join(normalizedApiKeyOf(ctx))
  }
  let resolved = resolveChatUrl({
    template: source,
    apiKey: ctx.apiKey || FALLBACK_API_KEY,
    serverAddress: ctx.serverAddress,
  })
  resolved = resolved
    .replaceAll('{model}', modelOf(ctx))
    .replaceAll('{openaiBaseUrl}', getOpenAiBaseUrl(ctx))
    .replaceAll(
      '{openaiChatCompletionsUrl}',
      getOpenAiChatCompletionsUrl(ctx.serverAddress)
    )
  return resolved
}

export function getDefaultQuickAccessClientConfigs(): QuickAccessClientConfig[] {
  return BUILTIN_CLIENTS.map((client) => ({
    id: client.id,
    enabled: true,
    method: 'url-scheme',
  }))
}

export function parseQuickAccessClientConfigs(
  raw: unknown
): QuickAccessClientConfig[] {
  let parsed = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      return getDefaultQuickAccessClientConfigs()
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return getDefaultQuickAccessClientConfigs()
  }
  const seen = new Set<string>()
  const configs: QuickAccessClientConfig[] = []
  for (const item of parsed) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const record = item as Record<string, unknown>
    const id = record.id
    if (typeof id !== 'string' || seen.has(id)) continue
    const isBuiltin = isBuiltinClientId(id)
    if (!isBuiltin && !id.startsWith('custom:')) continue
    const name = typeof record.name === 'string' ? record.name.trim() : ''
    const method: QuickAccessMethod =
      record.method === 'config-file' ? 'config-file' : 'url-scheme'
    if (!isBuiltin) {
      if (!name) continue
      if (method === 'url-scheme') {
        if (typeof record.url !== 'string' || !record.url.trim()) continue
      } else if (
        typeof record.filePath !== 'string' ||
        !record.filePath.trim() ||
        typeof record.content !== 'string' ||
        !record.content.trim()
      ) {
        continue
      }
    }
    seen.add(id)
    const config: QuickAccessClientConfig = {
      id,
      enabled: record.enabled !== false,
      method,
    }
    if (!isBuiltin) {
      config.name = name
      if (method === 'url-scheme') {
        config.url = String(record.url).trim()
      } else {
        config.filePath = String(record.filePath).trim()
        config.content = String(record.content)
      }
    }
    configs.push(config)
  }
  return configs.length > 0 ? configs : getDefaultQuickAccessClientConfigs()
}

export function buildQuickAccessEditorConfigs(
  raw: unknown
): QuickAccessClientConfig[] {
  const configured = parseQuickAccessClientConfigs(raw)
  const configuredIds = new Set(configured.map((item) => item.id))
  const missing = BUILTIN_CLIENTS.filter(
    (client) => !configuredIds.has(client.id)
  ).map((client) => ({
    id: client.id,
    enabled: false,
    method: 'url-scheme' as const,
  }))
  return [...configured, ...missing]
}

export const BUILTIN_CLIENTS: BuiltinClient[] = [
  {
    id: 'opencode',
    name: 'OpenCode',
    descriptionKey:
      'OpenCode is an open-source AI coding agent for the terminal. Register this service as an OpenAI-compatible provider in its config file.',
    docsUrl: 'https://opencode.ai/docs/',
    installCommand: 'curl -fsSL https://opencode.ai/install | bash',
    quickImport: { app: 'opencode', name: 'New API (OpenCode)' },
    snippets: (ctx) => [
      {
        labelKey: 'Configuration File',
        filePath: '~/.config/opencode/opencode.json',
        language: 'json',
        value: openCodeConfig(ctx),
      },
    ],
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    descriptionKey:
      "Claude Code is Anthropic's coding agent for the terminal. Import it into CC Switch in one click, or point it at this service with environment variables.",
    docsUrl: 'https://docs.claude.com/en/docs/claude-code',
    installCommand: 'npm install -g @anthropic-ai/claude-code',
    quickImport: { app: 'claude', name: 'New API (Claude Code)' },
    snippets: (ctx) => [
      {
        labelKey: 'Environment variables',
        language: 'bash',
        value: [
          `export ANTHROPIC_BASE_URL="${ctx.serverAddress}"`,
          `export ANTHROPIC_AUTH_TOKEN="${apiKeyOf(ctx)}"`,
        ].join('\n'),
      },
      {
        labelKey: 'Configuration File',
        filePath: '~/.claude/settings.json',
        language: 'json',
        value: claudeSettings(ctx),
      },
    ],
  },
  {
    id: 'codex',
    name: 'Codex',
    descriptionKey:
      "Codex is OpenAI's coding CLI. Import it into CC Switch in one click, or configure an OpenAI-compatible provider that points at this service.",
    docsUrl: 'https://github.com/openai/codex',
    installCommand: 'npm install -g @openai/codex',
    quickImport: { app: 'codex', name: 'New API (Codex)' },
    snippets: (ctx) => [
      {
        labelKey: 'Configuration File',
        filePath: '~/.codex/config.toml',
        language: 'toml',
        value: codexConfig(ctx),
      },
      {
        labelKey: 'Environment variables',
        language: 'bash',
        value: `export NEW_API_KEY="${apiKeyOf(ctx)}"`,
      },
    ],
  },
  {
    id: 'workbuddy',
    name: 'WorkBuddy',
    descriptionKey:
      "WorkBuddy is Tencent's desktop AI agent for everyday work. Import it into CC Switch in one click with the full Chat Completions endpoint, or add an OpenAI-compatible custom model in its models.json file.",
    docsUrl:
      'https://www.workbuddy.ai/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Model-Configuration',
    quickImport: { app: 'workbuddy', name: 'New API (WorkBuddy)' },
    snippets: (ctx) => [
      {
        labelKey: 'Configuration File',
        filePath: '~/.workbuddy/models.json',
        language: 'json',
        value: workBuddyModelsConfig(ctx),
      },
      {
        labelKey: 'Manual configuration',
        language: 'text',
        value: workBuddyManualConfig(ctx),
      },
    ],
  },
]
