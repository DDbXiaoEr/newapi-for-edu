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
  BarChart3,
  Boxes,
  KeyRound,
  Layers,
  Route,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'

const MODEL_ROWS = [
  { name: 'gpt-5.5', provider: 'OpenAI', price: '$2.50', latency: '182ms' },
  {
    name: 'claude-opus-4-8',
    provider: 'Anthropic',
    price: '$5.00',
    latency: '214ms',
  },
  {
    name: 'gemini-3.1-pro',
    provider: 'Google',
    price: '$1.25',
    latency: '161ms',
  },
  {
    name: 'deepseek-v4-pro',
    provider: 'DeepSeek',
    price: '$0.56',
    latency: '148ms',
  },
  { name: 'qwen3-max', provider: 'Alibaba', price: '$0.42', latency: '132ms' },
]

const CHART_BARS = [42, 58, 49, 74, 66, 88, 79, 96, 84, 92, 76, 100]

const SIDEBAR_ITEMS = [
  { icon: Boxes, label: '模型广场' },
  { icon: Route, label: '渠道' },
  { icon: KeyRound, label: '令牌' },
  { icon: Layers, label: '日志' },
  { icon: BarChart3, label: '数据看板' },
]

const SUMMARY_STATS = [
  { label: '请求数', value: '1.2M' },
  { label: 'Token 用量', value: '48.7M' },
  { label: '成本', value: '$128.40' },
  { label: '成功率', value: '99.98%' },
]

const RECENT_REQUESTS = [
  {
    time: '14:32:08',
    path: '/v1/chat/completions',
    model: 'gpt-5.5',
    status: '200',
    latency: '182ms',
  },
  {
    time: '14:32:05',
    path: '/v1/messages',
    model: 'claude-opus-4-8',
    status: '200',
    latency: '214ms',
  },
  {
    time: '14:32:01',
    path: '/v1/responses',
    model: 'gemini-3.1-pro',
    status: '200',
    latency: '161ms',
  },
]

export function ProductTour() {
  const { t } = useTranslation()

  return (
    <section className='mx-auto h-full w-full max-w-full px-4 pt-6 pb-10 md:max-w-screen-xl md:px-12 md:pt-10 lg:px-20'>
      <AnimateInView className='mx-auto flex w-full max-w-2xl flex-col items-center justify-center py-8'>
        <div className='home-section-badge relative inline-flex h-8 overflow-hidden rounded-full p-[1.5px] select-none'>
          <span
            aria-hidden='true'
            className='absolute top-1/2 left-1/2 aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2 animate-spin bg-[conic-gradient(from_90deg_at_50%_50%,#59dbee_0%,#fc73bf_50%,#59dbee_100%)] [animation-duration:3s]'
          />
          <span className='bg-primary text-primary-foreground relative inline-flex h-full w-full items-center justify-center rounded-full px-4 py-1 text-sm font-medium'>
            {t('产品演示')}
          </span>
        </div>
        <h2 className='text-foreground mt-6 text-center text-2xl leading-[1.1] font-medium text-balance sm:text-3xl md:text-5xl'>
          {t('走进控制台')}
        </h2>
        <p className='text-muted-foreground mt-4 max-w-xl text-center text-lg text-balance'>
          {t(
            '模型广场、加权路由、全链路分流与按量计费——画面来自真实的 New API 控制台，数据为演示数据。'
          )}
        </p>
      </AnimateInView>

      <AnimateInView>
        <div className='relative isolate mx-auto w-full max-w-6xl'>
          <div
            aria-hidden='true'
            className='pointer-events-none absolute -inset-4 -z-10 rounded-[2.5rem] bg-gradient-to-r from-[#59dbee]/25 to-[#fc73bf]/25 blur-3xl md:-inset-8'
          />
          <div
            role='img'
            aria-label={t('New API 产品演示')}
            className='border-foreground/10 bg-muted relative overflow-hidden rounded-2xl border shadow-2xl md:rounded-3xl'
          >
            <div
              aria-hidden='true'
              className='relative w-full overflow-hidden bg-gradient-to-br from-[#0b0e14] via-[#0f141d] to-[#0b0e14] text-zinc-300 lg:aspect-video'
            >
              {/* console top bar */}
              <div className='flex h-9 items-center gap-2 border-b border-white/8 px-3 md:h-11 md:px-4'>
                <div className='flex gap-1.5'>
                  <span className='size-2 rounded-full bg-[#ff5f57]' />
                  <span className='size-2 rounded-full bg-[#febc2e]' />
                  <span className='size-2 rounded-full bg-[#28c840]' />
                </div>
                <div className='mx-auto hidden items-center gap-2 rounded-md border border-white/8 bg-white/[0.03] px-3 py-1 text-[10px] text-zinc-500 sm:flex'>
                  <span className='size-1.5 rounded-full bg-emerald-400' />
                  console.newapi.local / dashboard
                </div>
                <div className='ml-auto flex items-center gap-2 text-[10px] text-zinc-500'>
                  <span className='rounded border border-white/8 bg-white/[0.03] px-1.5 py-0.5 font-mono'>
                    zh
                  </span>
                  <span className='size-5 rounded-full bg-gradient-to-br from-[#59dbee] to-[#fc73bf]' />
                </div>
              </div>

              <div className='flex lg:h-[calc(100%-2.75rem)]'>
                {/* sidebar */}
                <aside className='hidden w-40 shrink-0 flex-col gap-1 border-r border-white/8 p-3 sm:flex lg:w-48 lg:p-4'>
                  <div className='mb-3 flex items-center gap-2 px-2 text-xs font-semibold text-white'>
                    <span className='size-5 rounded-md bg-gradient-to-br from-[#59dbee] to-[#fc73bf]' />
                    New API
                  </div>
                  {SIDEBAR_ITEMS.map((item, index) => (
                    <div
                      key={item.label}
                      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[10px] lg:text-[11px] ${
                        index === 0
                          ? 'bg-white/[0.08] text-white'
                          : 'text-zinc-500'
                      }`}
                    >
                      <item.icon className='size-3.5' />
                      {item.label}
                    </div>
                  ))}
                  <div className='mt-auto rounded-lg border border-white/8 bg-white/[0.03] p-2.5'>
                    <div className='flex items-center gap-1.5 text-[9px] text-zinc-500'>
                      <Activity className='size-3 text-emerald-400' />
                      网关状态
                    </div>
                    <div className='mt-1 text-[11px] font-medium text-emerald-400'>
                      全部正常
                    </div>
                  </div>
                </aside>

                {/* main */}
                <div className='relative flex h-full min-w-0 flex-1 flex-col overflow-hidden p-3 lg:p-5'>
                  <div
                    aria-hidden='true'
                    className='animate-landing-scan pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-[#59dbee]/10 to-transparent'
                  />
                  <div className='grid grid-cols-2 gap-2 md:grid-cols-4 lg:gap-3'>
                    {SUMMARY_STATS.map((stat) => (
                      <div
                        key={stat.label}
                        className='rounded-lg border border-white/8 bg-white/[0.03] p-2.5 lg:p-3'
                      >
                        <div className='text-[9px] text-zinc-500 lg:text-[10px]'>
                          {stat.label}
                        </div>
                        <div className='mt-1 font-mono text-sm font-semibold text-white lg:text-base'>
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className='mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-5'>
                    <div className='flex flex-col rounded-lg border border-white/8 bg-white/[0.03] p-2.5 lg:col-span-3 lg:p-3'>
                      <div className='mb-2 flex items-center justify-between'>
                        <span className='text-[10px] font-medium text-zinc-300 lg:text-xs'>
                          模型广场
                        </span>
                        <span className='rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 text-[9px] text-emerald-400'>
                          健康
                        </span>
                      </div>
                      <div className='flex flex-1 flex-col justify-center gap-1'>
                        {MODEL_ROWS.map((model) => (
                          <div
                            key={model.name}
                            className='grid grid-cols-[1.5fr_1fr_auto_auto] items-center gap-2 rounded-md px-1.5 py-1.5 text-[9px] lg:px-2 lg:py-2 lg:text-[10px]'
                          >
                            <span className='truncate font-mono text-white/90'>
                              {model.name}
                            </span>
                            <span className='truncate text-zinc-500'>
                              {model.provider}
                            </span>
                            <span className='font-mono text-zinc-400'>
                              {model.price}
                            </span>
                            <span className='font-mono text-emerald-400'>
                              {model.latency}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className='flex min-h-0 flex-col gap-3 lg:col-span-2'>
                      <div className='rounded-lg border border-white/8 bg-white/[0.03] p-2.5 lg:p-3'>
                        <div className='mb-2 flex items-center justify-between text-[10px] text-zinc-300 lg:text-xs'>
                          <span>用量趋势</span>
                          <span className='font-mono text-emerald-400'>
                            +18.6%
                          </span>
                        </div>
                        <div className='flex h-16 items-end gap-1 lg:h-20'>
                          {CHART_BARS.map((height) => (
                            <span
                              key={height}
                              style={{ height: `${height}%` }}
                              className='flex-1 rounded-sm bg-gradient-to-t from-[#59dbee]/50 to-[#fc73bf]/80'
                            />
                          ))}
                        </div>
                      </div>
                      <div className='flex-1 rounded-lg border border-white/8 bg-white/[0.03] p-2.5 lg:p-3'>
                        <div className='mb-2 text-[10px] text-zinc-300 lg:text-xs'>
                          路由流量
                        </div>
                        <div className='space-y-2'>
                          {[
                            {
                              name: 'OpenAI',
                              value: '46%',
                              colorClass: 'bg-[#59dbee]',
                            },
                            {
                              name: 'Anthropic',
                              value: '28%',
                              colorClass: 'bg-[#fc73bf]',
                            },
                            {
                              name: 'Gemini',
                              value: '18%',
                              colorClass: 'bg-[#8b7dff]',
                            },
                          ].map((provider) => (
                            <div key={provider.name} className='space-y-1'>
                              <div className='flex justify-between text-[9px] text-zinc-500'>
                                <span>{provider.name}</span>
                                <span className='font-mono'>
                                  {provider.value}
                                </span>
                              </div>
                              <div className='h-1 overflow-hidden rounded-full bg-white/8'>
                                <div
                                  className={`h-full rounded-full ${provider.colorClass}`}
                                  style={{ width: provider.value }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className='mt-3 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2 lg:px-3'>
                    <div className='mb-1.5 flex items-center justify-between text-[10px] text-zinc-300 lg:text-xs'>
                      <span>最近请求</span>
                      <span className='font-mono text-[9px] text-emerald-400'>
                        live
                      </span>
                    </div>
                    <div className='space-y-1'>
                      {RECENT_REQUESTS.map((request) => (
                        <div
                          key={request.time}
                          className='grid grid-cols-[auto_1.4fr_1fr_auto_auto] items-center gap-2 text-[9px] lg:text-[10px]'
                        >
                          <span className='font-mono text-zinc-500'>
                            {request.time}
                          </span>
                          <span className='truncate font-mono text-zinc-300'>
                            {request.path}
                          </span>
                          <span className='truncate font-mono text-zinc-500'>
                            {request.model}
                          </span>
                          <span className='font-mono text-emerald-400'>
                            {request.status}
                          </span>
                          <span className='font-mono text-zinc-400'>
                            {request.latency}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <p className='sr-only'>
              {t(
                '一段 32 秒的无声循环视频：各家模型服务商汇入 New API；模型广场展示模型价格与健康度；同一段请求在 GPT、Claude、Gemini、DeepSeek 与 Qwen 之间切换；渠道按权重分流并自动重试失败请求；分流视图追踪从团队到渠道的每个 Token；数据看板与使用日志展示成本、延迟与逐次计费。'
              )}
            </p>
          </div>
        </div>
      </AnimateInView>
    </section>
  )
}
