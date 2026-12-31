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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/stores/auth-store'

const NOTICE_STORAGE_PREFIX = 'external_auth_email_notice:'

function isExternalAuthLoginMethod(method?: string): boolean {
  return method === 'ldap' || method === 'oauth:cas' || method === 'cas'
}

export function ExternalAuthEmailNotice() {
  const { t } = useTranslation()
  const user = useAuthStore((state) => state.auth.user)
  const session = useAuthStore((state) => state.auth.session)
  const sid = session?.sid ?? ''
  const shouldPrompt = Boolean(
    user &&
    !user.email?.trim() &&
    isExternalAuthLoginMethod(session?.login_method)
  )
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!shouldPrompt || !sid) {
      setOpen(false)
      return
    }
    const key = `${NOTICE_STORAGE_PREFIX}${sid}`
    try {
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    } catch {
      // Storage can be unavailable in privacy mode; still show the notice.
    }
    setOpen(true)
  }, [shouldPrompt, sid])

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={t('Email not set')}
      contentClassName='max-w-md'
      showCloseButton={false}
      footer={
        <Button type='button' onClick={() => setOpen(false)}>
          {t('Got it')}
        </Button>
      }
    >
      <p className='text-muted-foreground text-sm'>
        {t(
          'Your account has not set an email address yet. Please set your email address on the identity authentication platform. Your email will be synchronized automatically on your next login.'
        )}
      </p>
    </Dialog>
  )
}
