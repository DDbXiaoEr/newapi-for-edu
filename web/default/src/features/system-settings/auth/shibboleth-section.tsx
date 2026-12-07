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
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import * as z from 'zod'

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { getGroups } from '@/features/users/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import { FormNavigationGuard } from '../components/form-navigation-guard'
import {
  SettingsForm,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'
import {
  editorValueFromRules,
  stringifyGroupAssignmentEditorValue,
} from './group-assignment-rules'
import { GroupAssignmentRulesEditor } from './group-assignment-rules-editor'

const shibbolethSchema = z.object({
  shibboleth: z.object({
    enabled: z.boolean(),
    display_name: z.string(),
    user_id_header: z.string(),
    username_header: z.string(),
    display_name_header: z.string(),
    email_header: z.string(),
    group_header: z.string(),
    group: z.string(),
    identity_provider_header: z.string(),
    allowed_identity_providers: z.string(),
    access_attribute_header: z.string(),
    access_attribute_value: z.string(),
    trusted_proxies: z.string(),
    auto_register: z.boolean(),
    daily_quota: z
      .string()
      .regex(/^\d+$/, 'Enter a non-negative integer'),
    log_attribute_header: z.string(),
    group_assignment_rules: z.object({
      attribute: z.string(),
      rules: z.array(
        z.object({
          id: z.string(),
          pattern: z.string(),
          group: z.string(),
        })
      ),
    }),
  }),
})

type ShibbolethFormValues = z.infer<typeof shibbolethSchema>

type FlatShibbolethDefaults = {
  'shibboleth.enabled': boolean
  'shibboleth.display_name': string
  'shibboleth.user_id_header': string
  'shibboleth.username_header': string
  'shibboleth.display_name_header': string
  'shibboleth.email_header': string
  'shibboleth.group_header': string
  'shibboleth.group': string
  'shibboleth.identity_provider_header': string
  'shibboleth.allowed_identity_providers': string
  'shibboleth.access_attribute_header': string
  'shibboleth.access_attribute_value': string
  'shibboleth.trusted_proxies': string
  'shibboleth.auto_register': boolean
  'shibboleth.daily_quota': string
  'shibboleth.log_attribute_header': string
  'shibboleth.group_assignment_rules': string
}

const buildFormDefaults = (
  defaults: FlatShibbolethDefaults
): ShibbolethFormValues => ({
  shibboleth: {
    enabled: defaults['shibboleth.enabled'],
    display_name: defaults['shibboleth.display_name'] ?? '',
    user_id_header: defaults['shibboleth.user_id_header'] ?? '',
    username_header: defaults['shibboleth.username_header'] ?? '',
    display_name_header: defaults['shibboleth.display_name_header'] ?? '',
    email_header: defaults['shibboleth.email_header'] ?? '',
    group_header: defaults['shibboleth.group_header'] ?? '',
    group: defaults['shibboleth.group'] ?? '',
    identity_provider_header:
      defaults['shibboleth.identity_provider_header'] ?? '',
    allowed_identity_providers:
      defaults['shibboleth.allowed_identity_providers'] ?? '',
    access_attribute_header:
      defaults['shibboleth.access_attribute_header'] ?? '',
    access_attribute_value: defaults['shibboleth.access_attribute_value'] ?? '',
    trusted_proxies: defaults['shibboleth.trusted_proxies'] ?? '',
    auto_register: defaults['shibboleth.auto_register'],
    daily_quota: defaults['shibboleth.daily_quota'] ?? '0',
    log_attribute_header: defaults['shibboleth.log_attribute_header'] ?? '',
    group_assignment_rules: editorValueFromRules(
      defaults['shibboleth.group_assignment_rules']
    ),
  },
})

const normalizeFormValues = (
  values: ShibbolethFormValues
): FlatShibbolethDefaults => ({
  'shibboleth.enabled': values.shibboleth.enabled,
  'shibboleth.display_name': values.shibboleth.display_name,
  'shibboleth.user_id_header': values.shibboleth.user_id_header,
  'shibboleth.username_header': values.shibboleth.username_header,
  'shibboleth.display_name_header': values.shibboleth.display_name_header,
  'shibboleth.email_header': values.shibboleth.email_header,
  'shibboleth.group_header': values.shibboleth.group_header,
  'shibboleth.group': values.shibboleth.group,
  'shibboleth.identity_provider_header':
    values.shibboleth.identity_provider_header,
  'shibboleth.allowed_identity_providers':
    values.shibboleth.allowed_identity_providers,
  'shibboleth.access_attribute_header':
    values.shibboleth.access_attribute_header,
  'shibboleth.access_attribute_value': values.shibboleth.access_attribute_value,
  'shibboleth.trusted_proxies': values.shibboleth.trusted_proxies,
  'shibboleth.auto_register': values.shibboleth.auto_register,
  'shibboleth.daily_quota': values.shibboleth.daily_quota || '0',
  'shibboleth.log_attribute_header': values.shibboleth.log_attribute_header,
  'shibboleth.group_assignment_rules': stringifyGroupAssignmentEditorValue(
    values.shibboleth.group_assignment_rules
  ),
})

type ShibbolethSectionProps = {
  defaultValues: FlatShibbolethDefaults
}

function HeaderMappingField(props: {
  control: ReturnType<typeof useForm<ShibbolethFormValues>>['control']
  name:
    | 'shibboleth.user_id_header'
    | 'shibboleth.username_header'
    | 'shibboleth.display_name_header'
    | 'shibboleth.email_header'
    | 'shibboleth.group_header'
  label: string
  placeholder: string
  description: string
}) {
  return (
    <FormField
      control={props.control}
      name={props.name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{props.label}</FormLabel>
          <FormControl>
            <Input
              placeholder={props.placeholder}
              autoComplete='off'
              value={field.value ?? ''}
              onChange={(event) => field.onChange(event.target.value)}
              name={field.name}
              onBlur={field.onBlur}
              ref={field.ref}
            />
          </FormControl>
          <FormDescription>{props.description}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export function ShibbolethSection(props: ShibbolethSectionProps) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const groupsQuery = useQuery({
    queryKey: ['system-groups'],
    queryFn: async () => requireServerSuccess(await getGroups()),
    staleTime: 0,
    refetchOnMount: 'always',
  })
  const groups = (groupsQuery.data?.data || []).filter(
    (group) => group && group !== 'auto'
  )

  const formDefaults = useMemo(
    () => buildFormDefaults(props.defaultValues),
    [props.defaultValues]
  )

  const form = useForm<ShibbolethFormValues>({
    resolver: zodResolver(shibbolethSchema),
    defaultValues: formDefaults,
  })

  const baselineRef = useRef<FlatShibbolethDefaults>(props.defaultValues)
  const baselineSerializedRef = useRef<string>(
    JSON.stringify(props.defaultValues)
  )

  useEffect(() => {
    const serialized = JSON.stringify(props.defaultValues)
    if (serialized === baselineSerializedRef.current) return
    baselineRef.current = props.defaultValues
    baselineSerializedRef.current = serialized
    form.reset(buildFormDefaults(props.defaultValues))
  }, [props.defaultValues, form])

  const onSubmit = async (values: ShibbolethFormValues) => {
    const normalized = normalizeFormValues(values)
    const changedKeys = (
      Object.keys(normalized) as Array<keyof FlatShibbolethDefaults>
    ).filter((key) => normalized[key] !== baselineRef.current[key])

    if (changedKeys.length === 0) {
      toast.info(t('No changes to save'))
      return
    }

    for (const key of changedKeys) {
      await updateOption.mutateAsync({
        key,
        value: normalized[key],
      })
    }

    baselineRef.current = normalized
    baselineSerializedRef.current = JSON.stringify(normalized)
    form.reset(buildFormDefaults(normalized))
  }

  const handleReset = () => {
    form.reset(buildFormDefaults(baselineRef.current))
    toast.success(t('Form reset to saved values'))
  }

  return (
    <>
      <FormNavigationGuard when={form.formState.isDirty} />

      <SettingsSection title={t('Shibboleth SP')}>
        <div className='text-muted-foreground space-y-2 text-sm'>
          <p>
            {t(
              'Shibboleth SP authenticates the browser with your identity provider and forwards the asserted attributes as request headers.'
            )}
          </p>
          <p>
            {t(
              'Configure your reverse proxy so only the Shibboleth-protected path /api/user/shibboleth/login is forwarded with these headers. Requests are accepted only from the trusted proxy addresses below.'
            )}
          </p>
        </div>
        <Form {...form}>
          <SettingsForm onSubmit={form.handleSubmit(onSubmit)}>
            <SettingsPageFormActions
              onSave={form.handleSubmit(onSubmit)}
              onReset={handleReset}
              isSaving={updateOption.isPending}
              isResetDisabled={!form.formState.isDirty}
            />

            <FormField
              control={form.control}
              name='shibboleth.enabled'
              render={({ field }) => (
                <SettingsSwitchItem>
                  <SettingsSwitchContent>
                    <FormLabel>{t('Enable Shibboleth Login')}</FormLabel>
                    <FormDescription>
                      {t('Allow users to sign in with Shibboleth SP')}
                    </FormDescription>
                  </SettingsSwitchContent>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </SettingsSwitchItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.display_name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Login Button Label')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='Shibboleth'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Name shown on the sign-in button, defaults to Shibboleth'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='space-y-1 pt-2'>
              <FormLabel>{t('User attribute mapping')}</FormLabel>
              <FormDescription>
                {t(
                  'Choose which Shibboleth SP request header maps to each platform user attribute. Header names are case-insensitive.'
                )}
              </FormDescription>
            </div>

            <HeaderMappingField
              control={form.control}
              name='shibboleth.user_id_header'
              label={t('Unique User ID Header')}
              placeholder='Shib-uid'
              description={t(
                'Required header that uniquely identifies the user. It is also used as the username fallback.'
              )}
            />
            <HeaderMappingField
              control={form.control}
              name='shibboleth.username_header'
              label={t('Username Header')}
              placeholder={t('Defaults to the unique user ID header')}
              description={t('Header mapped to the platform username')}
            />
            <HeaderMappingField
              control={form.control}
              name='shibboleth.display_name_header'
              label={t('Display Name Header')}
              placeholder='Shib-displayName'
              description={t('Header mapped to the platform display name')}
            />
            <HeaderMappingField
              control={form.control}
              name='shibboleth.email_header'
              label={t('Email Header')}
              placeholder='Shib-mail'
              description={t('Header mapped to the platform email address')}
            />
            <HeaderMappingField
              control={form.control}
              name='shibboleth.group_header'
              label={t('User Group Header')}
              placeholder={t('Optional')}
              description={t(
                'Header whose value is used as the new user group. Leave empty to use the rules below.'
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.group'
              render={({ field }) => (
                <FormItem>
                  <div className='flex items-center justify-between gap-2'>
                    <FormLabel>{t('Assigned Group')}</FormLabel>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      onClick={() => void groupsQuery.refetch()}
                      disabled={groupsQuery.isFetching}
                      aria-label={t('Refresh groups')}
                    >
                      <RefreshCw
                        className={
                          groupsQuery.isFetching
                            ? 'h-4 w-4 animate-spin'
                            : 'h-4 w-4'
                        }
                      />
                    </Button>
                  </div>
                  <Select
                    value={field.value || '__none__'}
                    onValueChange={(value) =>
                      field.onChange(value === '__none__' ? '' : value)
                    }
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={t('Use header or rules')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value='__none__'>
                        {t('Use header or rules')}
                      </SelectItem>
                      {groups.map((group) => (
                        <SelectItem key={group} value={group}>
                          {group}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    {t(
                      'Every Shibboleth account is placed in this group on login, overriding the header and rules below.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className='space-y-1 pt-2'>
              <FormLabel>{t('Access control')}</FormLabel>
              <FormDescription>
                {t(
                  'Limit which identity providers and users may sign in through Shibboleth.'
                )}
              </FormDescription>
            </div>

            <FormField
              control={form.control}
              name='shibboleth.identity_provider_header'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Identity Provider Header')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='Shib-Identity-Provider'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t('Header that carries the identity provider entity ID')}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.allowed_identity_providers'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Allowed Identity Providers')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='https://idp.example.edu/idp/shibboleth'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Comma-separated identity provider entity IDs. Leave empty to accept any provider.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.access_attribute_header'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Access Restriction Header')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='Shib-eduPersonAffiliation'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Header used for access control. Leave empty to allow every authenticated user.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.access_attribute_value'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Required Header Values')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='student,staff'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Comma-separated allowed values. The user must match at least one.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.trusted_proxies'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Trusted Proxy Addresses')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='127.0.0.0/8,::1,10.0.0.0/8'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Comma-separated IP addresses or CIDR ranges allowed to inject Shibboleth headers. Use * only when the application is unreachable except through the SP.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.auto_register'
              render={({ field }) => (
                <SettingsSwitchItem>
                  <SettingsSwitchContent>
                    <FormLabel>{t('Auto-create users')}</FormLabel>
                    <FormDescription>
                      {t(
                        'Create an account on the first Shibboleth sign-in even when public registration is disabled.'
                      )}
                    </FormDescription>
                  </SettingsSwitchContent>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </SettingsSwitchItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.daily_quota'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Daily Trial Quota')}</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min='0'
                      step='1'
                      value={field.value ?? '0'}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Maximum quota a Shibboleth account may consume per calendar day. 0 means unlimited. The system-assigned API key is valid for one week and can be renewed.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.log_attribute_header'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Usage Log Attribute')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder='Shib-uid'
                      autoComplete='off'
                      value={field.value ?? ''}
                      onChange={(event) => field.onChange(event.target.value)}
                      name={field.name}
                      onBlur={field.onBlur}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'SP header written to every usage log for this account, for example Shib-uid or Shib-affiliation.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='shibboleth.group_assignment_rules'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('New user group assignment rules')}</FormLabel>
                  <FormControl>
                    <GroupAssignmentRulesEditor
                      value={field.value}
                      onChange={field.onChange}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </SettingsForm>
        </Form>
      </SettingsSection>
    </>
  )
}
