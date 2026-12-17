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
import { ArrowRight, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { PROJECT_SOURCE_URL } from '@/lib/constants'

import { BlackHole } from '../black-hole'
import { Stats } from './stats'

interface HeroProps {
  isAuthenticated?: boolean
}

const ATOMGIT_URL = 'https://atomgit.com/QuantumNous/new-api'

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const docsUrl =
    (status?.docs_link as string | undefined) || 'https://docs.newapi.pro'
  const docsIsExternal = docsUrl.startsWith('http')

  return (
    <section className='relative flex w-full flex-col overflow-hidden bg-black text-white lg:min-h-svh'>
      <div
        aria-hidden='true'
        className='absolute inset-0 bg-[radial-gradient(ellipse_42%_30%_at_50%_25%,rgba(89,219,238,0.09),transparent_55%),radial-gradient(ellipse_38%_26%_at_54%_27%,rgba(252,115,191,0.10),transparent_70%)] lg:bg-[radial-gradient(ellipse_36%_30%_at_74%_53%,rgba(89,219,238,0.09),transparent_55%),radial-gradient(ellipse_32%_26%_at_77%_55%,rgba(252,115,191,0.10),transparent_70%)]'
      />
      <BlackHole className='h-[clamp(30rem,140vw,42rem)] mask-[linear-gradient(to_bottom,black_30%,transparent_70%)] sm:h-[44rem] lg:h-full lg:mask-none' />
      <div
        aria-hidden='true'
        className='absolute inset-x-0 bottom-0 z-[1] h-[52%] bg-gradient-to-t from-black via-black/55 to-transparent lg:hidden'
      />
      <div
        aria-hidden='true'
        className='absolute inset-y-0 left-0 z-[1] hidden w-[55%] bg-gradient-to-r from-black via-black/40 to-transparent lg:block'
      />

      <div className='relative z-10 mx-auto flex w-full max-w-screen-xl flex-1 flex-col justify-start px-6 pt-24 pb-24 sm:pt-28 sm:pb-28 md:px-12 lg:justify-center lg:px-20 lg:pt-16 lg:pb-0'>
        <div className='flex w-full flex-col items-center text-center lg:max-w-2xl lg:items-start lg:text-left'>
          <div>
            <span className='inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3.5 py-1.5 text-xs tracking-wide text-zinc-300 lg:bg-white/[0.04] lg:text-zinc-400'>
              <span
                aria-hidden='true'
                className='size-1.5 rounded-full bg-gradient-to-r from-[#59dbee] to-[#fc73bf]'
              />
              {t('人工智能应用基座')}
            </span>
          </div>

          <h1 className='mt-1 w-full bg-gradient-to-b from-white via-white to-white/85 bg-clip-text py-5 text-[clamp(1.5rem,7vw,2.5rem)] leading-[1.08] font-medium tracking-tight text-balance text-transparent sm:text-5xl lg:text-[3.25rem] xl:text-[3.5rem]'>
            {t('承载 AI 应用，')}
            <br />
            {t('管理数字资产，连接未来')}
          </h1>

          <p className='mt-3 max-w-xl text-base leading-relaxed tracking-tight text-balance text-zinc-300 sm:mt-0 md:text-lg lg:text-zinc-400'>
            {t('请一个模型画一片星空，再请另一个为它配乐。')}
            <span className='mt-2 block whitespace-pre-line text-zinc-400 sm:mt-0 sm:whitespace-normal lg:text-zinc-500'>
              {t('从云端到桌边，它们在你自己的开源网关里相遇。')}
            </span>
          </p>

          <div className='mt-6 flex flex-col items-center gap-3 sm:mb-10 lg:items-start'>
            <div className='flex flex-wrap items-center justify-center gap-3 lg:justify-start'>
              {props.isAuthenticated ? (
                <Button
                  className='h-12 rounded-full bg-white px-7 text-black hover:bg-white/90 sm:h-11'
                  render={<Link to='/dashboard' />}
                >
                  {t('进入控制台')}
                  <ArrowRight
                    aria-hidden='true'
                    className='ml-1 size-4 transition-transform duration-300 group-hover/button:translate-x-0.5'
                  />
                </Button>
              ) : (
                <Button
                  className='h-12 rounded-full bg-white px-7 text-black hover:bg-white/90 sm:h-11'
                  render={<Link to='/sign-up' />}
                >
                  {t('立即开始')}
                  <ArrowRight
                    aria-hidden='true'
                    className='ml-1 size-4 transition-transform duration-300 group-hover/button:translate-x-0.5'
                  />
                </Button>
              )}

              {docsIsExternal ? (
                <Button
                  variant='outline'
                  className='h-12 rounded-full border-white/25 bg-white/5 px-6 text-white hover:bg-white/10 hover:text-white sm:h-11 dark:border-white/25 dark:bg-white/5 dark:hover:bg-white/10'
                  render={
                    <a
                      href={docsUrl}
                      target='_blank'
                      rel='noopener noreferrer'
                    />
                  }
                >
                  {t('产品详解')}
                </Button>
              ) : (
                <Button
                  variant='outline'
                  className='h-12 rounded-full border-white/25 bg-white/5 px-6 text-white hover:bg-white/10 hover:text-white sm:h-11 dark:border-white/25 dark:bg-white/5 dark:hover:bg-white/10'
                  render={<Link to={docsUrl} />}
                >
                  {t('产品详解')}
                </Button>
              )}
            </div>

            <div className='flex flex-row flex-wrap items-center justify-center gap-2 lg:justify-start'>
              <a
                href={PROJECT_SOURCE_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white sm:px-6 sm:text-base'
              >
                <Star aria-hidden='true' className='mr-1 size-4' />
                <span className='sm:hidden'>GitHub</span>
                <span className='hidden sm:inline'>Star on GitHub</span>
              </a>
              <a
                href={ATOMGIT_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white sm:px-6 sm:text-base'
              >
                <Star aria-hidden='true' className='mr-1 size-4' />
                <span className='sm:hidden'>AtomGit</span>
                <span className='hidden sm:inline'>Star on AtomGit</span>
              </a>
            </div>
          </div>

          <Stats className='mt-8 w-full max-w-lg sm:mt-10 lg:mt-12' />
        </div>
      </div>

      <p className='pointer-events-none absolute inset-x-6 bottom-3 z-10 text-center text-[0.625rem] leading-relaxed tracking-wide text-zinc-500 sm:inset-x-auto sm:right-6 sm:bottom-2 sm:text-right md:right-10'>
        {t('灵感源自《星际穿越》中的卡冈图雅')}
      </p>
      <div
        aria-hidden='true'
        className='to-background pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-20 bg-gradient-to-b from-transparent'
      />
    </section>
  )
}
