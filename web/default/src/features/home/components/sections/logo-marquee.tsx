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
  CherryStudio,
  Cline,
  Coze,
  Dify,
  FastGPT,
  LangChain,
  LobeHub,
  N8n,
  OpenWebUI,
  RooCode,
} from '@lobehub/icons'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'

const APPLICATIONS = [
  { name: 'LangChain', Icon: LangChain },
  { name: 'Cline', Icon: Cline },
  { name: 'Open WebUI', Icon: OpenWebUI },
  { name: 'Dify', Icon: Dify },
  { name: 'LobeHub', Icon: LobeHub },
  { name: 'FastGPT', Icon: FastGPT },
  { name: 'Cherry Studio', Icon: CherryStudio },
  { name: 'n8n', Icon: N8n },
  { name: 'Roo Code', Icon: RooCode },
  { name: 'Coze', Icon: Coze },
]

export function LogoMarquee() {
  const { t } = useTranslation()
  const marqueeItems = [
    ...APPLICATIONS.map((item) => ({
      ...item,
      key: item.name,
      hidden: false,
    })),
    ...APPLICATIONS.map((item) => ({
      ...item,
      key: `duplicate-${item.name}`,
      hidden: true,
    })),
  ]

  return (
    <section className='mx-auto h-full w-full max-w-full px-4 md:max-w-screen-xl md:px-12 lg:px-20'>
      <AnimateInView>
        <div className='py-14'>
          <div className='mx-auto px-4 md:px-8'>
            <h2 className='text-muted-foreground text-center text-sm font-medium uppercase'>
              {t('为全球 AI 应用提供能力')}
            </h2>
            <div className='mt-8'>
              <div
                className='relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]'
                style={{ '--animation-duration': '45s' } as CSSProperties}
              >
                <ul className='animate-landing-marquee flex w-max gap-4 hover:[animation-play-state:paused]'>
                  {marqueeItems.map((item) => (
                    <li
                      key={item.key}
                      aria-hidden={item.hidden}
                      className='text-muted-foreground/70 hover:text-foreground flex shrink-0 items-center gap-3 px-6 transition-colors'
                    >
                      <item.Icon size={26} className='shrink-0' />
                      <span className='text-xl font-semibold tracking-tight whitespace-nowrap'>
                        {item.name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </AnimateInView>
    </section>
  )
}
