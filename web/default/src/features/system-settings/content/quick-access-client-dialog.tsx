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
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import * as z from 'zod'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  QUICK_ACCESS_METHOD_OPTIONS,
  type QuickAccessMethod,
} from '@/features/quick-access/lib/clients'

export type CustomClientFormData = {
  name: string
  method: QuickAccessMethod
  url: string
  filePath: string
  content: string
}

const createCustomClientSchema = (t: (key: string) => string) =>
  z
    .object({
      name: z.string().trim().min(1, t('Client name is required')),
      method: z.enum(['url-scheme', 'config-file']),
      url: z.string(),
      filePath: z.string(),
      content: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.method === 'url-scheme' && !values.url.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['url'],
          message: t('URL template is required'),
        })
      }
      if (values.method === 'config-file') {
        if (!values.filePath.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['filePath'],
            message: t('Configuration file path is required'),
          })
        }
        if (!values.content.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['content'],
            message: t('Configuration file content is required'),
          })
        }
      }
    })

type CustomClientFormValues = z.infer<
  ReturnType<typeof createCustomClientSchema>
>

function PlaceholderHints() {
  const { t } = useTranslation()
  const hints = [
    {
      token: '{key}',
      description: t(
        'Selected API key. A sk- prefix is added automatically if missing.'
      ),
    },
    {
      token: '{address}',
      description: t(
        'Server address. URL-encoded in URL templates; used as-is in configuration files.'
      ),
    },
    {
      token: '{model}',
      description: t('First available model for the current user.'),
    },
    {
      token: '{openaiBaseUrl}',
      description: t(
        'OpenAI-compatible base URL. Respects the full OpenAI API path option.'
      ),
    },
    {
      token: '{openaiChatCompletionsUrl}',
      description: t(
        'Full Chat Completions endpoint, for example https://host/v1/chat/completions.'
      ),
    },
  ]
  return (
    <div className='bg-muted/40 space-y-2 rounded-lg border p-3 text-xs'>
      <div className='space-y-1'>
        <p className='font-medium'>{t('Supported placeholders')}</p>
        <p className='text-muted-foreground'>
          {t(
            'Use the placeholders below to insert the current API key, server address, and model.'
          )}
        </p>
      </div>
      <ul className='space-y-1.5'>
        {hints.map((hint) => (
          <li
            key={hint.token}
            className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'
          >
            <code className='bg-background rounded px-1.5 py-0.5 font-mono'>
              {hint.token}
            </code>
            <span className='text-muted-foreground'>{hint.description}</span>
          </li>
        ))}
        <li className='flex flex-wrap items-baseline gap-x-2 gap-y-0.5'>
          <span className='flex flex-wrap gap-1'>
            {[
              '{cherryConfig}',
              '{aionuiConfig}',
              '{deepchatConfig}',
              '{aqbotConfig}',
            ].map((token) => (
              <code
                key={token}
                className='bg-background rounded px-1.5 py-0.5 font-mono'
              >
                {token}
              </code>
            ))}
          </span>
          <span className='text-muted-foreground'>
            {t(
              'Preset configuration token used by supported clients such as Cherry Studio, AionUI, DeepChat, and AQBot.'
            )}
          </span>
        </li>
      </ul>
    </div>
  )
}

const CUSTOM_CLIENT_FORM_ID = 'quick-access-custom-client-form'

type QuickAccessClientDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (data: CustomClientFormData) => void
  editData?: CustomClientFormData | null
}

const EMPTY_VALUES: CustomClientFormValues = {
  name: '',
  method: 'url-scheme',
  url: '',
  filePath: '',
  content: '',
}

export function QuickAccessClientDialog(props: QuickAccessClientDialogProps) {
  const { t } = useTranslation()
  const isEditMode = Boolean(props.editData)
  const schema = createCustomClientSchema(t)
  const form = useForm<CustomClientFormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_VALUES,
  })

  useEffect(() => {
    if (props.editData) {
      form.reset(props.editData)
    } else {
      form.reset(EMPTY_VALUES)
    }
  }, [props.editData, form, props.open])

  const method = form.watch('method')
  const methodItems = QUICK_ACCESS_METHOD_OPTIONS.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }))

  const handleSubmit = (values: CustomClientFormValues) => {
    props.onSave({
      name: values.name.trim(),
      method: values.method,
      url: values.method === 'url-scheme' ? values.url.trim() : '',
      filePath: values.method === 'config-file' ? values.filePath.trim() : '',
      content: values.method === 'config-file' ? values.content : '',
    })
    form.reset(EMPTY_VALUES)
    props.onOpenChange(false)
  }

  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={isEditMode ? t('Edit client') : t('Add client')}
      description={t(
        'Add a custom client to the Quick Access page. Choose a URL scheme or a configuration file.'
      )}
      contentClassName='sm:max-w-[560px]'
      contentHeight='auto'
      bodyClassName='space-y-4'
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            onClick={() => props.onOpenChange(false)}
          >
            {t('Cancel')}
          </Button>
          <Button type='submit' form={CUSTOM_CLIENT_FORM_ID}>
            {isEditMode ? t('Update') : t('Add')}
          </Button>
        </>
      }
    >
      <Form {...form}>
        <form
          id={CUSTOM_CLIENT_FORM_ID}
          onSubmit={form.handleSubmit(handleSubmit)}
          className='space-y-4'
        >
          <FormField
            control={form.control}
            name='name'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('Client name')}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={t('Please enter client name')}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name='method'
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('Access method')}</FormLabel>
                <Select
                  items={methodItems}
                  value={field.value}
                  onValueChange={(value) => {
                    if (value) field.onChange(value as QuickAccessMethod)
                  }}
                >
                  <FormControl>
                    <SelectTrigger className='w-full'>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {methodItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {method === 'url-scheme' ? (
            <FormField
              control={form.control}
              name='url'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('URL template')}</FormLabel>
                  <FormControl>
                    <Textarea
                      className='min-h-24 font-mono text-xs'
                      placeholder={t('example://open?url={address}&key={key}')}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Use the placeholders below to insert the current API key, server address, and model.'
                    )}
                  </FormDescription>
                  <PlaceholderHints />
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <>
              <FormField
                control={form.control}
                name='filePath'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Configuration file path')}</FormLabel>
                    <FormControl>
                      <Input
                        className='font-mono text-xs'
                        placeholder={t('~/.config/example/config.json')}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='content'
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Configuration file content')}</FormLabel>
                    <FormControl>
                      <Textarea
                        className='min-h-40 font-mono text-xs'
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      {t(
                        'Use the placeholders below to insert the current API key, server address, and model.'
                      )}
                    </FormDescription>
                    <PlaceholderHints />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          )}
        </form>
      </Form>
    </Dialog>
  )
}
