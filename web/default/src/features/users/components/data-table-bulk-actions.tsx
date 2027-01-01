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
import type { Table } from '@tanstack/react-table'
import { Coins } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTableBulkActions as BulkActionsToolbar } from '@/components/data-table'
import { Button } from '@/components/ui/button'

import type { User } from '../types'
import { BatchUserQuotaDialog } from './batch-user-quota-dialog'

interface DataTableBulkActionsProps {
  table: Table<User>
}

export function DataTableBulkActions({ table }: DataTableBulkActionsProps) {
  const { t } = useTranslation()
  const [quotaTargets, setQuotaTargets] = useState<User[] | null>(null)
  const selectedRows = table.getFilteredSelectedRowModel().rows

  return (
    <>
      <BulkActionsToolbar table={table} entityName='user'>
        <Button
          variant='outline'
          size='sm'
          onClick={() =>
            setQuotaTargets(selectedRows.map((row) => row.original))
          }
        >
          <Coins aria-hidden='true' />
          {t('Batch Adjust Quota')}
        </Button>
      </BulkActionsToolbar>
      <BatchUserQuotaDialog
        open={quotaTargets !== null}
        onOpenChange={(open) => {
          if (!open) setQuotaTargets(null)
        }}
        users={quotaTargets ?? []}
        onSuccess={() => {
          table.resetRowSelection()
          setQuotaTargets(null)
        }}
      />
    </>
  )
}
