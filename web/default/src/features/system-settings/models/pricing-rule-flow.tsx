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
import { ArrowDown, ArrowRight, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import {
  formatPricingAmount,
  type PricingCurrency,
} from '@/features/model-pricing/currency'
import { BILLING_VARS } from '@/features/pricing/lib/billing-expr'
import { formatBillingCondition } from '@/features/pricing/lib/billing-expression/condition-display'
import {
  flattenVisualPricingRules,
  visualConditionExpression,
  type VisualBillingDocument,
  type VisualPricingNode,
} from '@/features/pricing/lib/billing-expression/visual'
import { cn } from '@/lib/utils'

type FlowChainProps = {
  node: VisualPricingNode
  source: string
  currency: PricingCurrency
  imageCount?: boolean
  prefix?: string
  nested?: boolean
}

function tierPriceSummary(
  tier: Extract<VisualPricingNode, { kind: 'tier' }>,
  props: Pick<FlowChainProps, 'currency' | 'imageCount'>,
  t: ReturnType<typeof useTranslation>['t']
): string {
  if (tier.billingUnit === 'request') {
    const price = formatPricingAmount(tier.fixedPrice, props.currency) || '—'
    return `${price} / ${props.imageCount ? t('image') : t('request')}`
  }
  if (tier.prices.length === 0) return '—'
  const parts = tier.prices.map((price) => {
    const label = t(
      BILLING_VARS.find((variable) => variable.key === price.variable)
        ?.shortLabel ?? price.variable
    )
    return `${label}: ${formatPricingAmount(price.value, props.currency) || '—'}`
  })
  return `${parts.join(' · ')} /${t('1M token')}`
}

function conditionSummary(
  node: VisualPricingNode,
  source: string,
  t: ReturnType<typeof useTranslation>['t'],
  locale: string
): string {
  if (node.kind === 'tier') return t('No preceding rule matched')
  const expression = visualConditionExpression(node.condition, source)
  const description = expression
    ? formatBillingCondition(expression, t, locale)
    : null
  return description || expression || t('Tier conditions')
}

function RuleFlowOutcome(props: FlowChainProps & { number: string }) {
  const { t } = useTranslation()
  const outcome = props.node.kind === 'branch' ? props.node.yes : props.node
  if (outcome.kind === 'branch') {
    return (
      <div className='border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20 min-w-0 flex-1 rounded-lg border px-3 py-2'>
        <p className='text-xs font-medium'>{t('When conditions match')}</p>
        <div className='mt-2 border-l-2 border-emerald-300 pl-3 dark:border-emerald-800'>
          <RuleFlowChain
            source={props.source}
            currency={props.currency}
            imageCount={props.imageCount}
            node={outcome}
            prefix={`${props.number}.`}
            nested
          />
        </div>
      </div>
    )
  }
  const name =
    outcome.label || t('Pricing rule {{number}}', { number: props.number })
  return (
    <div className='border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20 min-w-0 flex-1 rounded-lg border px-3 py-2'>
      <div className='flex flex-wrap items-center gap-2'>
        <Badge variant='secondary'>{t('Then charge')}</Badge>
        <span className='min-w-0 text-sm font-medium break-all'>
          {name}
        </span>
      </div>
      <p className='text-muted-foreground mt-1 text-xs tabular-nums break-words'>
        {tierPriceSummary(outcome, props, t)}
      </p>
    </div>
  )
}

function RuleFlowChain(props: FlowChainProps) {
  const { t, i18n } = useTranslation()
  const rules = flattenVisualPricingRules(props.node)
  const prefix = props.prefix ?? ''
  return (
    <ol
      aria-label={
        props.nested ? t('When conditions match') : t('Rule evaluation flow')
      }
      className='min-w-0 space-y-0'
    >
      {rules.map((rule, index) => {
        const number = `${prefix}${index + 1}`
        const fallback = index > 0 && rule.kind === 'tier'
        const tier = rule.kind === 'tier' ? rule : rule.yes
        const name =
          tier.kind === 'tier' && tier.label
            ? tier.label
            : t('Pricing rule {{number}}', { number })
        return (
          <li key={rule.id} className='min-w-0'>
            <div className='flex flex-col gap-1 lg:flex-row lg:items-stretch lg:gap-2'>
              <div
                className={cn(
                  'min-w-0 flex-1 rounded-lg border px-3 py-2',
                  rule.kind === 'branch'
                    ? 'border-blue-200 bg-blue-50/60 dark:border-blue-900/60 dark:bg-blue-950/20'
                    : 'bg-muted/40 border-dashed'
                )}
              >
                <div className='flex flex-wrap items-center gap-2'>
                  <Badge
                    variant='secondary'
                    className='shrink-0 tabular-nums'
                  >
                    {number}
                  </Badge>
                  <span className='min-w-0 text-sm font-medium break-all'>
                    {name}
                  </span>
                  {fallback && (
                    <Badge variant='outline'>{t('Fallback tier')}</Badge>
                  )}
                </div>
                <p className='text-muted-foreground mt-1 text-xs break-words'>
                  {conditionSummary(rule, props.source, t, i18n.language)}
                </p>
              </div>
              <div className='flex items-center justify-center gap-1 py-0.5 text-xs'>
                <ArrowRight
                  aria-hidden='true'
                  className='text-emerald-600 hidden size-3.5 shrink-0 lg:block dark:text-emerald-400'
                />
                <ArrowDown
                  aria-hidden='true'
                  className='text-emerald-600 size-3.5 shrink-0 lg:hidden dark:text-emerald-400'
                />
                <Badge
                  variant='outline'
                  className='border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300'
                >
                  {fallback ? t('Fallback') : t('Matched')}
                </Badge>
              </div>
              <RuleFlowOutcome {...props} number={number} />
            </div>
            {index < rules.length - 1 && (
              <div className='text-muted-foreground flex items-center gap-1.5 py-2 pl-3 text-xs'>
                <ArrowDown aria-hidden='true' className='size-3.5 shrink-0' />
                <span>{t('Not matched, continue to next rule')}</span>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function PricingRuleFlow(props: {
  document: VisualBillingDocument
  currency: PricingCurrency
}) {
  const { t } = useTranslation()
  return (
    <figure
      aria-label={t('Rule evaluation flow')}
      className='bg-background min-w-0 space-y-2 rounded-lg border p-3'
    >
      <figcaption className='space-y-1'>
        <p className='text-xs font-medium'>{t('How rules are evaluated')}</p>
        <p className='text-muted-foreground text-xs'>
          {t(
            'Rules are checked from top to bottom. The first matching condition determines the price. The final fallback applies only when no earlier rule matched.'
          )}
        </p>
      </figcaption>
      <div className='text-muted-foreground flex items-center gap-1.5 text-xs font-medium'>
        <Play aria-hidden='true' className='size-3' />
        {t('Start')}
      </div>
      <RuleFlowChain
        node={props.document.root}
        source={props.document.source}
        currency={props.currency}
        imageCount={props.document.imageCount}
      />
    </figure>
  )
}
