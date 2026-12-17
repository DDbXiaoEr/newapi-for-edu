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
import { useRef, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

interface CounterProps {
  end: number
  suffix?: string
  duration?: number
}

function Counter(props: CounterProps) {
  const { end, suffix = '', duration = 1600 } = props
  const { i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const ref = useRef<HTMLSpanElement>(null)
  const startedRef = useRef(false)

  const formatValue = useCallback(
    (v: number) => formatNumber(Math.round(v), locale),
    [locale]
  )

  const animate = useCallback(() => {
    const el = ref.current
    if (!el) return
    const start = performance.now()
    const step = (now: number) => {
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      el.textContent = `${formatValue(eased * end)}${suffix}`
      if (progress < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [end, duration, suffix, formatValue])

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (mq.matches || startedRef.current) {
      el.textContent = `${formatValue(end)}${suffix}`
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !startedRef.current) {
          startedRef.current = true
          animate()
          observer.unobserve(el)
        }
      },
      { threshold: 0.5 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [animate, end, suffix, formatValue])

  return (
    <span ref={ref} className='tabular-nums'>
      {formatValue(0)}
      {suffix}
    </span>
  )
}

interface StatItem {
  end: number
  suffix: string
  label: string
}

interface StatsProps {
  className?: string
}

export function Stats(props: StatsProps) {
  const { t } = useTranslation()

  const stats: StatItem[] = [
    { end: 50, suffix: '+', label: t('上游服务接入') },
    { end: 100, suffix: '+', label: t('模型计费支持') },
    { end: 50, suffix: '+', label: t('兼容 API 路由') },
  ]

  return (
    <div
      className={cn(
        'grid grid-cols-3 sm:flex sm:items-center',
        props.className
      )}
    >
      {stats.map((s, index) => (
        <div
          key={s.label}
          className={cn(
            'flex min-w-0 flex-col items-center gap-1 px-2 sm:px-5 md:px-8 lg:items-start',
            index > 0 && 'border-white/10 border-l sm:border-l',
            index === 0 && 'sm:pl-0 lg:pl-0'
          )}
        >
          <span className='font-heading text-xl font-medium tracking-tight text-white md:text-3xl'>
            <Counter end={s.end} suffix={s.suffix} />
          </span>
          <span className='text-center text-[10px] tracking-wide whitespace-nowrap text-zinc-400 uppercase md:text-xs lg:text-left lg:text-zinc-500'>
            {s.label}
          </span>
        </div>
      ))}
    </div>
  )
}
