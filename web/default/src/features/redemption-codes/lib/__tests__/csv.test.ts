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
import { createInstance } from 'i18next'
import { describe, expect, test } from 'vitest'

import type { Redemption } from '../../types'
import {
  buildRedemptionCsv,
  getRedemptionCsvHeader,
  getRedemptionCsvRow,
} from '../csv'

async function chineseTranslator() {
  const i18n = createInstance()
  await i18n.init({
    lng: 'zh',
    resources: {
      zh: {
        translation: {
          ID: 'ID',
          Name: '名称',
          Status: '状态',
          'Redemption Code': '兑换码',
          Quota: '额度',
          Created: '创建时间',
          Expires: '过期',
          'Redeemed By': '兑换人',
          Unused: '未使用',
          Disabled: '禁用',
          Used: '已使用',
          Expired: '已过期',
          Never: '永不过期',
        },
      },
    },
  })
  return i18n.t
}

function code(overrides: Partial<Redemption>): Redemption {
  return {
    id: 1,
    user_id: 1,
    name: 'launch',
    key: 'key-1',
    status: 1,
    quota: 250000,
    created_time: new Date(2026, 9, 12, 8, 30, 5).getTime() / 1000,
    redeemed_time: 0,
    expired_time: 0,
    used_user_id: 0,
    ...overrides,
  }
}

describe('redemption CSV export', () => {
  test('header lists the table columns in order', async () => {
    const t = await chineseTranslator()

    expect(getRedemptionCsvHeader(t)).toEqual([
      'ID',
      '名称',
      '状态',
      '兑换码',
      '额度',
      '创建时间',
      '过期',
      '兑换人',
    ])
  })

  test('unused never-expiring code row matches the table values', async () => {
    const t = await chineseTranslator()
    const header = getRedemptionCsvHeader(t)
    const row = getRedemptionCsvRow(code({}), t)

    expect(row).toHaveLength(header.length)
    expect(row).toEqual([
      '1',
      'launch',
      '未使用',
      'key-1',
      '$0.5',
      '2026-10-12 08:30:05',
      '永不过期',
      '',
    ])
  })

  test('enabled code past its expiry is labelled expired', async () => {
    const t = await chineseTranslator()

    const row = getRedemptionCsvRow(
      code({ expired_time: new Date(2026, 0, 1).getTime() / 1000 }),
      t
    )

    expect(row[2]).toBe('已过期')
  })

  test('used code keeps the redeeming user id in its column', async () => {
    const t = await chineseTranslator()

    const row = getRedemptionCsvRow(
      code({ status: 3, used_user_id: 42, redeemed_time: 1 }),
      t
    )

    expect(row[2]).toBe('已使用')
    expect(row[7]).toBe('42')
  })

  test('disabled code is labelled disabled', async () => {
    const t = await chineseTranslator()

    expect(getRedemptionCsvRow(code({ status: 2 }), t)[2]).toBe('禁用')
  })

  test('built file quotes cells, keeps line breaks and defuses formulas', async () => {
    const t = await chineseTranslator()

    const lines = buildRedemptionCsv(
      [
        code({ id: 2, name: '=HYPERLINK("x")', key: 'a"b' }),
        code({ id: 3, name: '多行\n名称', key: 'key-3' }),
      ],
      t
    )

    expect(lines).toEqual([
      '"ID","名称","状态","兑换码","额度","创建时间","过期","兑换人"\r\n',
      `"2","'=HYPERLINK(""x"")","未使用","a""b","$0.5","2026-10-12 08:30:05","永不过期",""\r\n`,
      `"3","多行\n名称","未使用","key-3","$0.5","2026-10-12 08:30:05","永不过期",""\r\n`,
    ])
  })
})
