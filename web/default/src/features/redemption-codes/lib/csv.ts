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
import { toCsvLine } from '@/lib/csv'
import { formatQuota, formatTimestampToDate } from '@/lib/format'

import { REDEMPTION_STATUSES } from '../constants'
import type { Redemption } from '../types'
import { isRedemptionExpired } from './utils'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** Status label of one code, resolving the virtual "Expired" state. */
function getStatusLabel(code: Redemption, t: Translate): string {
  if (isRedemptionExpired(code.expired_time, code.status)) {
    return t('Expired')
  }
  const config = REDEMPTION_STATUSES[code.status]
  return config ? t(config.labelKey) : ''
}

/** Expiry label of one code, with 0 meaning it never expires. */
function getExpiresLabel(code: Redemption, t: Translate): string {
  if (code.expired_time === 0) {
    return t('Never')
  }
  return formatTimestampToDate(code.expired_time)
}

/**
 * Column titles of the exported redemption CSV file, matching the
 * redemption table columns.
 */
export function getRedemptionCsvHeader(t: Translate): string[] {
  return [
    t('ID'),
    t('Name'),
    t('Status'),
    t('Redemption Code'),
    t('Quota'),
    t('Created'),
    t('Expires'),
    t('Redeemed By'),
  ]
}

/** One redemption code as the cells under getRedemptionCsvHeader. */
export function getRedemptionCsvRow(code: Redemption, t: Translate): string[] {
  return [
    String(code.id),
    code.name,
    getStatusLabel(code, t),
    code.key,
    formatQuota(code.quota),
    formatTimestampToDate(code.created_time),
    getExpiresLabel(code, t),
    code.used_user_id === 0 ? '' : String(code.used_user_id),
  ]
}

/** Selected codes as CSV lines ready for downloadCsv, header included. */
export function buildRedemptionCsv(
  codes: Redemption[],
  t: Translate
): string[] {
  return [
    toCsvLine(getRedemptionCsvHeader(t)),
    ...codes.map((code) => toCsvLine(getRedemptionCsvRow(code, t))),
  ]
}
