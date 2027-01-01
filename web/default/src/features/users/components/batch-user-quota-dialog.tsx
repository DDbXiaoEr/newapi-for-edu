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
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { formatQuota, parseQuotaFromDollars } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'

import { adjustUsersQuota } from '../api'
import type { QuotaAdjustMode, User } from '../types'
import { QuotaAdjustmentFields } from './quota-adjustment-fields'
import { useUsers } from './users-provider'

interface BatchUserQuotaDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  users: User[]
  onSuccess: () => void
}

export function BatchUserQuotaDialog(props: BatchUserQuotaDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { triggerRefresh } = useUsers()
  const [mode, setMode] = useState<QuotaAdjustMode>('add')
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)

  const amountValue = Number.parseFloat(amount) || 0
  const quotaValue = parseQuotaFromDollars(Math.abs(amountValue))
  const selectedCount = props.users.length

  const getPreviewText = () => {
    if (selectedCount === 0) return ''
    switch (mode) {
      case 'add':
        return t('Add {{amount}} to each of the {{count}} selected users', {
          amount: formatQuota(quotaValue),
          count: selectedCount,
        })
      case 'subtract':
        return t(
          'Subtract {{amount}} from each of the {{count}} selected users',
          {
            amount: formatQuota(quotaValue),
            count: selectedCount,
          }
        )
      case 'override':
        return t('Set the quota of {{count}} selected users to {{amount}}', {
          amount: formatQuota(parseQuotaFromDollars(amountValue)),
          count: selectedCount,
        })
      default:
        return ''
    }
  }

  const resetState = () => {
    setAmount('')
    setMode('add')
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) resetState()
    props.onOpenChange(open)
  }

  const handleConfirm = async () => {
    if (selectedCount === 0) return
    if (!amount && mode !== 'override') return
    if (quotaValue <= 0 && mode !== 'override') return

    setLoading(true)
    try {
      const value =
        mode === 'override' ? parseQuotaFromDollars(amountValue) : quotaValue
      const result = await adjustUsersQuota({
        ids: props.users.map((user) => user.id),
        mode,
        value: mode === 'override' ? value : Math.abs(value),
      })
      if (result.success) {
        const updated = result.data?.updated ?? 0
        const skipped = result.data?.skipped ?? 0
        if (updated === 0) {
          toast.success(t('No users were updated'))
        } else if (skipped > 0) {
          toast.success(
            t('Adjusted quota for {{updated}} users, skipped {{skipped}}', {
              updated,
              skipped,
            })
          )
        } else {
          toast.success(t('Adjusted quota for {{updated}} users', { updated }))
        }
        resetState()
        props.onOpenChange(false)
        triggerRefresh()
        await queryClient.invalidateQueries({ queryKey: ['users'] })
        props.onSuccess()
      } else {
        handleServerError(result, t('Failed to adjust quota'))
      }
    } catch (e: unknown) {
      handleServerError(e, t('Failed to adjust quota'))
    } finally {
      setLoading(false)
    }
  }

  const handleCancel = () => {
    resetState()
    props.onOpenChange(false)
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={handleOpenChange}
      title={t('Batch Adjust Quota')}
      description={t('Select an operation mode and enter the amount')}
      contentHeight='auto'
      bodyClassName='space-y-4'
      footer={
        <>
          <Button variant='outline' onClick={handleCancel} disabled={loading}>
            {t('Cancel')}
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? t('Processing...') : t('Confirm')}
          </Button>
        </>
      }
    >
      <QuotaAdjustmentFields
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode)
          setAmount('')
        }}
        amount={amount}
        onAmountChange={setAmount}
        previewText={getPreviewText()}
        onEnter={handleConfirm}
        disabled={loading}
      />
    </Dialog>
  )
}
