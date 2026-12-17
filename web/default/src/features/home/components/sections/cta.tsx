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
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { Button } from '@/components/ui/button'

interface CTAProps {
  isAuthenticated?: boolean
}

export function CTA(props: CTAProps) {
  const { t } = useTranslation()

  return (
    <section className='mx-auto h-full w-full max-w-full overflow-hidden px-4 py-10 md:max-w-screen-xl md:px-12 lg:px-20'>
      <AnimateInView>
        <div className='relative overflow-hidden rounded-3xl'>
          <div
            aria-hidden='true'
            className='pointer-events-none absolute inset-0 flex items-start justify-center'
          >
            <div className='relative h-[28rem] w-full max-w-3xl'>
              <div className='absolute top-10 left-1/2 h-64 w-[34rem] max-w-[95vw] origin-top -translate-x-1/2 rounded-[100%] bg-[conic-gradient(from_180deg_at_50%_0%,transparent_240deg,var(--primary)_330deg,transparent_360deg)] opacity-35 blur-2xl' />
              <div className='bg-primary absolute top-1/2 left-1/2 h-36 w-64 -translate-x-1/2 -translate-y-[6rem] rounded-full opacity-30 blur-3xl' />
              <div className='bg-primary absolute top-1/2 left-1/2 h-0.5 w-[30rem] max-w-[90vw] -translate-x-1/2 -translate-y-[7rem] opacity-50' />
              <div className='from-background absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t to-transparent' />
            </div>
          </div>

          <div className='relative z-10 flex flex-col items-center px-5 py-24 text-center md:py-32'>
            <h2 className='from-foreground to-foreground/60 w-full max-w-4xl bg-gradient-to-b bg-clip-text text-3xl leading-tight font-medium tracking-tight text-transparent sm:text-4xl md:text-7xl'>
              {t('迈入 AI 基础设施的未来')}
            </h2>
            <p className='text-muted-foreground mx-auto mt-5 max-w-md text-base leading-normal'>
              {t(
                '体验统一接入所有 AI 服务商的方案。智能路由与成本优化，构建更快、扩展更稳。'
              )}
            </p>
            <div className='mt-8 flex min-h-11 items-center justify-center'>
              {props.isAuthenticated ? (
                <Button
                  size='lg'
                  className='h-10 rounded-md px-5'
                  render={<Link to='/dashboard' />}
                >
                  {t('进入控制台')}
                  <ArrowRight aria-hidden='true' className='ml-1 size-4' />
                </Button>
              ) : (
                <Button
                  size='lg'
                  className='h-10 rounded-md px-5'
                  render={<Link to='/sign-up' />}
                >
                  {t('立即开始')}
                  <ArrowRight aria-hidden='true' className='ml-1 size-4' />
                </Button>
              )}
            </div>
          </div>
        </div>
      </AnimateInView>
    </section>
  )
}
