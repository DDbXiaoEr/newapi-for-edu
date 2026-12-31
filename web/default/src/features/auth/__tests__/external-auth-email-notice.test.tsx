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
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { useAuthStore } from '@/stores/auth-store'

import { ExternalAuthEmailNotice } from '../components/external-auth-email-notice'

const NOTICE_TEXT =
  'Your account has not set an email address yet. Please set your email address on the identity authentication platform. Your email will be synchronized automatically on your next login.'

function setSession(loginMethod: string, email?: string, sid = 'sid-1') {
  useAuthStore.getState().auth.setBundle({
    access_token: 'access-token',
    token_type: 'Bearer',
    access_expires_at: Math.floor(Date.now() / 1000) + 3600,
    session: {
      sid,
      current: true,
      login_method: loginMethod,
      ip: '127.0.0.1',
      user_agent: 'test',
      created_at: Math.floor(Date.now() / 1000),
      last_active_at: Math.floor(Date.now() / 1000),
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    },
    user: {
      id: 1,
      username: 'student',
      role: 1,
      email,
    },
  })
}

afterEach(() => {
  cleanup()
  useAuthStore.getState().auth.reset()
  window.sessionStorage.clear()
})

describe('external auth email notice', () => {
  it('prompts an LDAP user without an email and does not repeat for the same session', async () => {
    setSession('ldap', '')
    const { unmount } = render(<ExternalAuthEmailNotice />)

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(NOTICE_TEXT)).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    unmount()
    render(<ExternalAuthEmailNotice />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('prompts a CAS user without an email', async () => {
    setSession('oauth:cas')
    render(<ExternalAuthEmailNotice />)

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(NOTICE_TEXT)).toBeInTheDocument()
  })

  it('does not prompt when the email is already set', async () => {
    setSession('ldap', 'student@example.com')
    render(<ExternalAuthEmailNotice />)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('does not prompt for a local password login without an email', async () => {
    setSession('password')
    render(<ExternalAuthEmailNotice />)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})
