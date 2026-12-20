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
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { AuthenticatedLayout } from '../components/authenticated-layout'

const statusState = vi.hoisted(() => ({
  value: {
    user_agreement_enabled: false,
    privacy_policy_enabled: false,
  },
}))

vi.mock('@tanstack/react-router', () => ({
  Link: (props: { to: string; children?: ReactNode }) => (
    <a href={props.to}>{props.children}</a>
  ),
}))

vi.mock('@/hooks/use-system-config', () => ({
  useSystemConfig: () => ({
    systemName: 'Edu API',
    logo: '/logo.png',
    loading: false,
  }),
}))

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({
    status: statusState.value,
    loading: false,
  }),
}))

vi.mock('@/components/command-menu', () => ({
  CommandMenu: () => null,
}))

vi.mock('@/components/page-transition', () => ({
  AnimatedOutlet: () => <div>Console page content</div>,
}))

vi.mock('../components/app-header', () => ({
  AppHeader: () => <header>App header</header>,
}))

vi.mock('../components/app-sidebar', () => ({
  AppSidebar: () => <aside>App sidebar</aside>,
}))

describe('authenticated layout', () => {
  it('shows the site copyright and project attribution at the bottom of console pages', () => {
    statusState.value = {
      user_agreement_enabled: false,
      privacy_policy_enabled: false,
    }

    render(<AuthenticatedLayout />)

    expect(screen.getByText('Console page content')).toBeInTheDocument()

    const footer = screen.getByRole('contentinfo')
    const year = new Date().getFullYear()
    expect(within(footer).getByText(/Edu API/)).toHaveTextContent(
      `© ${year} Edu API. footer.defaultCopyright`
    )
    expect(
      within(footer).getByRole('link', { name: 'New API contributors' })
    ).toHaveAttribute('href', 'https://github.com/QuantumNous/new-api')
    expect(
      within(footer).getByRole('link', { name: '源代码' })
    ).toHaveAttribute('href', 'https://github.com/DDbXiaoEr/newapi-for-edu')
  })

  it('shows legal links in the console footer when configured', () => {
    statusState.value = {
      user_agreement_enabled: true,
      privacy_policy_enabled: true,
    }

    render(<AuthenticatedLayout />)

    const footer = screen.getByRole('contentinfo')
    expect(
      within(footer).getByRole('link', { name: 'User Agreement' })
    ).toHaveAttribute('href', '/user-agreement')
    expect(
      within(footer).getByRole('link', { name: 'Privacy Policy' })
    ).toHaveAttribute('href', '/privacy-policy')
  })
})
