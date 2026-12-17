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
import { AlibabaCloud, CherryStudio } from '@lobehub/icons'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'

interface Partner {
  id: string
  nameKey?: string
  name?: string
  mark: ReactNode
}

const PARTNERS: Partner[] = [
  {
    id: 'cherry-studio',
    name: 'Cherry Studio',
    mark: <CherryStudio size={30} />,
  },
  {
    id: 'aionui',
    name: 'AionUi',
    mark: (
      <span className='flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#59dbee] to-[#8b7dff] text-sm font-bold text-white'>
        A
      </span>
    ),
  },
  {
    id: 'pku',
    nameKey: '北京大学大数据研究院',
    mark: (
      <span className='border-foreground/25 flex size-10 items-center justify-center rounded-full border-2 text-[11px] font-bold tracking-tight'>
        PKU
      </span>
    ),
  },
  {
    id: 'waffo',
    mark: (
      <span className='text-2xl font-bold tracking-[-0.06em] lowercase'>
        waffo
      </span>
    ),
  },
  {
    id: 'alibaba-cloud',
    nameKey: '阿里云',
    mark: <AlibabaCloud size={30} />,
  },
  {
    id: 'oceanbase',
    mark: (
      <span className='text-xl font-semibold tracking-tight'>OceanBase</span>
    ),
  },
]

export function TrustedBy() {
  const { t } = useTranslation()

  return (
    <section className='mx-auto h-full w-full max-w-full px-4 py-10 md:max-w-screen-xl md:px-12 lg:px-20'>
      <AnimateInView className='mx-auto flex w-full max-w-xl flex-col items-center justify-center py-8'>
        <div className='home-section-badge relative inline-flex h-8 overflow-hidden rounded-full p-[1.5px] select-none'>
          <span
            aria-hidden='true'
            className='absolute top-1/2 left-1/2 aspect-square w-[150%] -translate-x-1/2 -translate-y-1/2 animate-spin bg-[conic-gradient(from_90deg_at_50%_50%,#59dbee_0%,#fc73bf_50%,#59dbee_100%)] [animation-duration:3s]'
          />
          <span className='bg-primary text-primary-foreground relative inline-flex h-full w-full items-center justify-center rounded-full px-4 py-1 text-sm font-medium'>
            {t('信赖之选')}
          </span>
        </div>
        <h2 className='text-foreground mt-6 text-center text-2xl leading-[1.1] font-medium sm:text-3xl md:text-5xl'>
          {t('信赖我们的用户与合作伙伴')}
        </h2>
        <p className='text-muted-foreground mt-4 max-w-lg text-center text-lg'>
          {t(
            '从头部云厂商到前沿 AI 公司，各行业团队都在生产环境中运行 New API。'
          )}
        </p>
      </AnimateInView>

      <AnimateInView>
        <div className='border-foreground/10 overflow-hidden rounded-3xl border'>
          <div className='grid grid-cols-2 lg:grid-cols-3'>
            {PARTNERS.map((partner) => (
              <div
                key={partner.id}
                className='border-foreground/10 text-muted-foreground/80 hover:text-foreground hover:bg-foreground/[0.03] -mt-px -ml-px flex min-h-[7.5rem] items-center justify-center gap-2 border-t border-l px-1.5 py-8 transition-colors sm:gap-3 sm:px-5'
              >
                <span className='inline-flex shrink-0 items-center justify-center'>
                  {partner.mark}
                </span>
                <span className='text-center text-sm leading-snug font-medium sm:text-base'>
                  {partner.nameKey ? t(partner.nameKey) : partner.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </AnimateInView>
    </section>
  )
}
