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
import {
  Activity,
  ArrowRight,
  Search,
  Waypoints,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { Input } from '@/components/ui/input'
import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'

const SEARCH_MODELS = [
  'gpt-5.5',
  'claude-opus-4-8',
  'gemini-3.1-pro',
  'deepseek-v4-pro',
  'llama-4-maverick',
  'mistral-large-3',
]

const PROVIDERS = [
  'OpenAI',
  'Anthropic',
  'Gemini',
  'DeepSeek',
  '通义千问',
  '豆包',
  'Ollama',
  'Azure',
]

const CALENDAR_DAYS: { key: string; label: string | null; muted?: boolean }[] =
  [
    { key: 'prev-29', label: null },
    { key: 'prev-30', label: null },
    ...Array.from({ length: 31 }, (_, index) => ({
      key: `day-${index + 1}`,
      label: String(index + 1),
    })),
    { key: 'next-1', label: '1', muted: true },
    { key: 'next-2', label: '2', muted: true },
  ]

interface FeatureCardProps {
  title: string
  description: string
  icon: LucideIcon
  visual: ReactNode
  href: string
  className?: string
}

function FeatureCard(props: FeatureCardProps) {
  const { t } = useTranslation()
  const isExternal = props.href.startsWith('http')
  const Icon = props.icon

  return (
    <div
      className={cn(
        'group border-border/60 bg-card relative col-span-3 flex flex-col justify-between overflow-hidden rounded-xl border [box-shadow:0_-20px_80px_-20px_color-mix(in_oklab,var(--foreground)_10%,transparent)_inset]',
        props.className
      )}
    >
      <div>{props.visual}</div>
      <div className='pointer-events-none z-10 flex flex-col gap-1 p-6 transition-all duration-300 group-hover:-translate-y-10'>
        <Icon
          aria-hidden='true'
          className='text-muted-foreground h-12 w-12 origin-left transition-all duration-300 ease-in-out group-hover:scale-75'
        />
        <h3 className='text-foreground text-xl font-semibold'>{props.title}</h3>
        <p className='text-muted-foreground max-w-lg'>{props.description}</p>
      </div>
      <div className='absolute bottom-0 flex w-full translate-y-10 flex-row items-center p-4 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100'>
        <a
          href={props.href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className='text-foreground hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors'
        >
          {t('了解更多')}
          <ArrowRight aria-hidden='true' className='size-4' />
        </a>
      </div>
      <div className='group-hover:bg-muted/50 pointer-events-none absolute inset-0 transition-all duration-300' />
    </div>
  )
}

function ApiEndpointVisual() {
  const { t } = useTranslation()
  return (
    <div>
      <div className='bg-card text-card-foreground border-border absolute top-10 left-10 flex w-[85%] max-w-[22rem] origin-top flex-col gap-4 rounded-none rounded-tl-md border border-r-0 [mask-image:linear-gradient(to_top,transparent_0%,#000_100%)] py-6 transition-all duration-300 ease-out group-hover:scale-105'>
        <div className='grid gap-1.5 px-6'>
          <div className='leading-none font-semibold'>
            {t('一套 API 覆盖全部')}
          </div>
          <div className='text-muted-foreground text-sm'>
            {t('100% OpenAI 兼容端点，支持所有 AI 服务商。')}
          </div>
        </div>
        <div className='-mt-1 px-6'>
          <label
            htmlFor='home-api-endpoint-demo'
            className='mb-2 flex items-center gap-2 text-sm leading-none font-medium'
          >
            {t('API 端点')}
          </label>
          <Input
            id='home-api-endpoint-demo'
            readOnly
            tabIndex={-1}
            disabled
            placeholder='https://api.example.com/v1'
            className='focus-visible:ring-0'
          />
        </div>
      </div>
    </div>
  )
}

function ModelSearchVisual() {
  const { t } = useTranslation()
  return (
    <div>
      <div className='bg-popover text-popover-foreground border-border absolute top-10 right-10 w-[70%] translate-x-0 rounded-md border [mask-image:linear-gradient(to_top,transparent_40%,#000_100%)] p-2 transition-all duration-300 ease-out group-hover:-translate-x-10'>
        <div className='relative'>
          <Search
            aria-hidden='true'
            className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2'
          />
          <Input
            readOnly
            tabIndex={-1}
            aria-label={t('搜索模型…')}
            placeholder={t('搜索模型…')}
            className='pl-8'
          />
        </div>
        <div className='mt-1'>
          {SEARCH_MODELS.map((model) => (
            <div
              key={model}
              className='hover:bg-muted rounded-md px-4 py-2 text-sm'
            >
              {model}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function ProviderVisual() {
  const topRow = PROVIDERS.slice(0, 4)
  const bottomRow = PROVIDERS.slice(4)
  return (
    <div>
      <div className='absolute inset-x-10 top-8 [mask-image:linear-gradient(to_top,transparent_0%,#000_100%)]'>
        <div className='grid grid-cols-3 gap-2.5'>
          {topRow.map((provider) => (
            <div
              key={provider}
              className='border-border bg-background/80 flex h-14 items-center justify-center gap-2 rounded-lg border text-xs font-medium shadow-sm transition-all duration-300 group-hover:-translate-y-1'
            >
              <span
                aria-hidden='true'
                className='size-2 rounded-full bg-gradient-to-br from-[#59dbee] to-[#fc73bf]'
              />
              {provider}
            </div>
          ))}
          <div className='border-border bg-card relative z-10 flex h-14 items-center justify-center gap-2 rounded-lg border text-xs font-semibold shadow-md'>
            <span
              aria-hidden='true'
              className='size-4 rounded-md bg-gradient-to-br from-[#59dbee] to-[#fc73bf]'
            />
            New API
          </div>
          {bottomRow.map((provider) => (
            <div
              key={provider}
              className='border-border bg-background/80 flex h-14 items-center justify-center gap-2 rounded-lg border text-xs font-medium shadow-sm transition-all duration-300 group-hover:translate-y-1'
            >
              <span
                aria-hidden='true'
                className='size-2 rounded-full bg-gradient-to-br from-[#59dbee] to-[#fc73bf]'
              />
              {provider}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function UsageAnalyticsVisual() {
  const { t } = useTranslation()
  return (
    <div>
      <div className='border-border bg-background absolute top-10 right-10 w-[78%] origin-top rounded-md border [mask-image:linear-gradient(to_top,transparent_35%,#000_100%)] p-3 shadow-sm transition-all duration-300 ease-out group-hover:scale-105'>
        <div className='mb-2 flex items-center justify-between text-xs font-medium'>
          <span>{t('December 2026')}</span>
          <span className='text-muted-foreground font-mono text-[10px]'>
            {t('用量分析')}
          </span>
        </div>
        <div className='text-muted-foreground grid grid-cols-7 gap-0.5 text-center text-[10px]'>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
            <span key={day} className='py-1'>
              {day}
            </span>
          ))}
          {CALENDAR_DAYS.map((day) => (
            <span
              key={day.key}
              className={cn(
                'text-foreground/80 flex size-7 items-center justify-center justify-self-center rounded-md text-[11px]',
                day.label === null && 'opacity-0',
                day.muted && 'text-muted-foreground/50',
                day.label === '16' &&
                  'bg-primary text-primary-foreground font-medium'
              )}
            >
              {day.label ?? ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Features() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const docsUrl =
    (status?.docs_link as string | undefined) || 'https://docs.newapi.pro'

  return (
    <section className='mx-auto h-full w-full max-w-full px-4 pt-10 md:max-w-screen-xl md:px-12 lg:px-20'>
      <AnimateInView className='flex w-full flex-col items-center justify-center py-8'>
        <div className='home-section-badge relative inline-flex h-8 overflow-hidden rounded-full p-[1.5px] select-none'>
          <span
            aria-hidden='true'
            className='absolute top-1/2 left-1/2 aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2 animate-spin bg-[conic-gradient(from_90deg_at_50%_50%,#59dbee_0%,#fc73bf_50%,#59dbee_100%)] [animation-duration:3s]'
          />
          <span className='bg-primary text-primary-foreground relative inline-flex h-full w-full items-center justify-center rounded-full px-4 py-1 text-sm font-medium'>
            {t('能力')}
          </span>
        </div>
        <h2 className='text-foreground mt-6 text-center text-3xl leading-[1.1] font-medium md:text-5xl'>
          {t('企业级 AI 网关')}
        </h2>
        <p className='text-muted-foreground mt-4 max-w-lg text-center text-lg'>
          {t(
            'New API 是统一的 AI 网关与资产管理平台，接入 30+ AI 服务商，支持智能路由与成本管控。'
          )}
        </p>
      </AnimateInView>

      <AnimateInView>
        <div className='grid w-full auto-rows-[22rem] grid-cols-3 gap-4 py-8'>
          <FeatureCard
            title={t('统一 API 接入')}
            description={t('通过单一统一端点接入 30+ AI 服务商。')}
            icon={Zap}
            visual={<ApiEndpointVisual />}
            href={docsUrl}
            className='lg:col-span-1'
          />
          <FeatureCard
            title={t('模型选择')}
            description={t('从 100+ 款模型中自由选择，覆盖多家服务商。')}
            icon={Search}
            visual={<ModelSearchVisual />}
            href={docsUrl}
            className='lg:col-span-2'
          />
          <FeatureCard
            title={t('多服务商支持')}
            description={t(
              '把云端 API 接进来，也试试刚在自己电脑上跑起来的模型。'
            )}
            icon={Waypoints}
            visual={<ProviderVisual />}
            href={docsUrl}
            className='lg:col-span-2'
          />
          <FeatureCard
            title={t('用量分析')}
            description={t('监控用量、追踪成本并优化表现。')}
            icon={Activity}
            visual={<UsageAnalyticsVisual />}
            href={docsUrl}
            className='lg:col-span-1'
          />
        </div>
      </AnimateInView>
    </section>
  )
}
