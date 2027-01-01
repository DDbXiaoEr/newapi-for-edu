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
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCurrencyDisplay, getCurrencyLabel } from '@/lib/currency'
import { cn } from '@/lib/utils'

import type { QuotaAdjustMode } from '../types'

const QUOTA_ADJUST_MODES: readonly QuotaAdjustMode[] = [
  'add',
  'subtract',
  'override',
]

type QuotaAdjustmentFieldsProps = {
  mode: QuotaAdjustMode
  onModeChange: (mode: QuotaAdjustMode) => void
  amount: string
  onAmountChange: (amount: string) => void
  previewText: string
  onEnter?: () => void
  disabled?: boolean
}

export function QuotaAdjustmentFields(props: QuotaAdjustmentFieldsProps) {
  const { t } = useTranslation()
  const amountInputId = useId()
  const { meta: currencyMeta } = getCurrencyDisplay()
  const currencyLabel = getCurrencyLabel()
  const tokensOnly = currencyMeta.kind === 'tokens'

  const getModeLabel = (mode: QuotaAdjustMode) => {
    switch (mode) {
      case 'add':
        return t('Add')
      case 'subtract':
        return t('Subtract')
      case 'override':
        return t('Override')
    }
  }

  const placeholder = tokensOnly
    ? t('Enter amount in tokens')
    : t('Enter amount in {{currency}}', { currency: currencyLabel })

  return (
    <div className='space-y-4'>
      <div className='text-muted-foreground text-sm'>{props.previewText}</div>

      <div className='space-y-2'>
        <Label>{t('Mode')}</Label>
        <div className='flex gap-1'>
          {QUOTA_ADJUST_MODES.map((mode) => (
            <Button
              key={mode}
              type='button'
              variant='outline'
              size='sm'
              disabled={props.disabled}
              className={cn(
                props.mode === mode &&
                  'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
              )}
              onClick={() => props.onModeChange(mode)}
            >
              {getModeLabel(mode)}
            </Button>
          ))}
        </div>
      </div>

      <div className='space-y-2'>
        <Label htmlFor={amountInputId}>
          {t('Amount')} ({currencyLabel})
        </Label>
        <Input
          id={amountInputId}
          type='number'
          step={tokensOnly ? 1 : 0.000001}
          min={props.mode === 'override' ? undefined : 0}
          placeholder={placeholder}
          value={props.amount}
          disabled={props.disabled}
          onChange={(e) => props.onAmountChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') props.onEnter?.()
          }}
        />
      </div>
    </div>
  )
}
