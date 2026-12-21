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
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CTA } from '../cta'
import { Features } from '../features'
import { Hero } from '../hero'
import { LogoMarquee } from '../logo-marquee'
import { ProductTour } from '../product-tour'

vi.mock('@tanstack/react-router', () => ({
  Link: (props: { to: string; children?: ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({
    status: { docs_link: 'https://docs.example.com' },
    loading: false,
  }),
}))

vi.mock('@lobehub/icons', () => {
  const names = [
    'CherryStudio',
    'Cline',
    'Coze',
    'Dify',
    'FastGPT',
    'LangChain',
    'LobeHub',
    'N8n',
    'OpenWebUI',
    'RooCode',
    'AlibabaCloud',
  ]
  const makeIcon = () => {
    const Icon = (props: { size?: number }) => (
      <span data-testid='brand-icon' data-size={props.size} />
    )
    return Object.assign(Icon, { Color: Icon })
  }
  return Object.fromEntries(names.map((name) => [name, makeIcon()]))
})

vi.mock('../../black-hole', () => ({
  BlackHole: () => <div data-testid='black-hole' />,
}))

afterEach(() => {
  cleanup()
})

describe('home landing layout', () => {
  it('shows the requested hero slogan and primary actions', () => {
    render(<Hero />)

    const heading = screen.getByRole('heading', {
      name: /承载 AI 应用/,
    })
    expect(heading).toHaveTextContent('管理数字资产，连接未来')
    expect(screen.getByRole('link', { name: '立即开始' })).toHaveAttribute(
      'href',
      '/sign-up'
    )
    expect(
      screen.queryByRole('link', { name: '产品详解' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '产品详解' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Star on GitHub/i })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /AtomGit/i })
    ).not.toBeInTheDocument()
  })

  it('sends authenticated visitors to the dashboard', () => {
    render(<Hero isAuthenticated />)

    expect(screen.getByRole('link', { name: /进入控制台/ })).toHaveAttribute(
      'href',
      '/dashboard'
    )
    expect(
      screen.queryByRole('link', { name: '立即开始' })
    ).not.toBeInTheDocument()
  })

  it('renders the product tour and logo marquee', () => {
    render(
      <>
        <ProductTour />
        <LogoMarquee />
      </>
    )

    expect(
      screen.getByRole('heading', { name: '走进控制台' })
    ).toBeInTheDocument()
    expect(screen.getByText('产品演示')).toBeInTheDocument()
    expect(screen.getAllByText('LangChain').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Cherry Studio').length).toBeGreaterThan(0)
  })

  it('renders the feature bento cards with docs links', () => {
    render(<Features />)

    expect(
      screen.getByRole('heading', { name: '统一的 AI 网关' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '统一 API 接入' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '模型选择' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: '多服务商支持' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: '用量分析' })
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '了解更多' })).toHaveLength(3)
  })

  it('switches the final call to action after sign-in', () => {
    const { rerender } = render(<CTA />)
    expect(
      screen.getByRole('heading', { name: '迈入 AI 基础设施的未来' })
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /立即开始/ })).toHaveAttribute(
      'href',
      '/sign-up'
    )

    rerender(<CTA isAuthenticated />)
    expect(screen.getByRole('link', { name: /进入控制台/ })).toHaveAttribute(
      'href',
      '/dashboard'
    )
    expect(
      screen.queryByRole('link', { name: /立即开始/ })
    ).not.toBeInTheDocument()
  })
})
