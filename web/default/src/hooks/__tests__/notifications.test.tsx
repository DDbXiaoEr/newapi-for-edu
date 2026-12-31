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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useNotificationStore } from '@/stores/notification-store'

import { useNotifications } from '../use-notifications'

vi.mock('@/hooks/use-status', () => ({
  useStatus: () => ({
    status: {
      announcements_enabled: true,
      announcements: [
        {
          id: 7,
          content: 'Scheduled maintenance',
          publishDate: '2026-01-01T00:00:00Z',
        },
      ],
    },
    loading: false,
  }),
}))

vi.mock('@/lib/api', () => ({
  getNotice: vi.fn(async () => ({
    success: true,
    data: 'System notice',
  })),
}))

function NotificationsHarness() {
  const notifications = useNotifications()
  return (
    <div>
      <span data-testid='unread'>{notifications.unreadCount}</span>
      <span data-testid='notice-unread'>{notifications.unreadNoticeCount}</span>
      <span data-testid='announcement-unread'>
        {notifications.unreadAnnouncementsCount}
      </span>
      <button type='button' onClick={notifications.markAllAsRead}>
        mark-all
      </button>
    </div>
  )
}

let client: QueryClient

beforeEach(() => {
  window.localStorage.clear()
  useNotificationStore.setState({
    lastReadNotice: '',
    readAnnouncementKeys: [],
    closedUntilDate: null,
  })
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  window.localStorage.clear()
})

describe('useNotifications', () => {
  it('clears notice and announcement unread counts when marking all as read', async () => {
    render(
      <QueryClientProvider client={client}>
        <NotificationsHarness />
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('unread')).toHaveTextContent('2')
    })
    expect(screen.getByTestId('notice-unread')).toHaveTextContent('1')
    expect(screen.getByTestId('announcement-unread')).toHaveTextContent('1')

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'mark-all' }))

    await waitFor(() => {
      expect(screen.getByTestId('unread')).toHaveTextContent('0')
    })
    expect(screen.getByTestId('notice-unread')).toHaveTextContent('0')
    expect(screen.getByTestId('announcement-unread')).toHaveTextContent('0')
    expect(useNotificationStore.getState().lastReadNotice).toBe('System notice')
    expect(useNotificationStore.getState().readAnnouncementKeys).toContain(
      'id:7'
    )
  })
})
