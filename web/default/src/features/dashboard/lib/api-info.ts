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
import type { PingStatus } from '@/features/dashboard/types'

/**
 * Normalize an API base URL to the full OpenAI Chat Completions endpoint.
 */
export function toOpenAiChatCompletionsUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, '')
  if (!normalized) return ''
  if (normalized.endsWith('/v1/chat/completions')) return normalized
  if (normalized.endsWith('/v1')) return `${normalized}/chat/completions`
  return `${normalized}/v1/chat/completions`
}

/**
 * Derive the OpenAI Models endpoint from any API base address.
 */
export function toOpenAiModelsUrl(url: string): string {
  let normalized = url.trim().replace(/\/+$/, '')
  if (!normalized) return ''
  if (normalized.endsWith('/v1/chat/completions')) {
    normalized = normalized.slice(0, -'/v1/chat/completions'.length)
  }
  if (normalized.endsWith('/v1/models')) return normalized
  if (normalized.endsWith('/v1')) return `${normalized}/models`
  return `${normalized}/v1/models`
}

/**
 * Derive the quota query endpoint from any API base address.
 */
export function toQuotaQueryUrl(url: string): string {
  let normalized = url.trim().replace(/\/+$/, '')
  if (!normalized) return ''
  if (normalized.endsWith('/v1/chat/completions')) {
    normalized = normalized.slice(0, -'/v1/chat/completions'.length)
  } else if (normalized.endsWith('/v1')) {
    normalized = normalized.slice(0, -'/v1'.length)
  }
  if (normalized.endsWith('/api/usage/token')) return `${normalized}/`
  return `${normalized}/api/usage/token/`
}

/**
 * Get color class for latency status
 */
export function getLatencyColorClass(latency: number): string {
  if (latency < 200) {
    return 'text-green-600 dark:text-green-400'
  }
  if (latency < 500) {
    return 'text-yellow-600 dark:text-yellow-400'
  }
  return 'text-red-600 dark:text-red-400'
}

/**
 * Test URL latency
 */
export async function testUrlLatency(url: string): Promise<PingStatus> {
  try {
    const startTime = performance.now()
    await fetch(url, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-cache',
    })
    const endTime = performance.now()
    const latency = Math.round(endTime - startTime)

    return { latency, testing: false, error: false }
  } catch {
    return { latency: null, testing: false, error: true }
  }
}

/**
 * Open external speed test link
 */
export function openExternalSpeedTest(url: string): void {
  const encodedUrl = encodeURIComponent(url)
  const speedTestUrl = `https://www.tcptest.cn/http/${encodedUrl}`
  window.open(speedTestUrl, '_blank', 'noopener,noreferrer')
}

/**
 * Get default ping status
 */
export function getDefaultPingStatus(): PingStatus {
  return {
    latency: null,
    testing: false,
    error: false,
  }
}
