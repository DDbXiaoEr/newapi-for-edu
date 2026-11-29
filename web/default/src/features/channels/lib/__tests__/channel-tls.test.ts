import { describe, expect, test } from 'vitest'

import { channelSchema } from '../../types'
import {
  CHANNEL_FORM_DEFAULT_VALUES,
  buildSettingJSON,
  channelFormSchema,
  transformChannelToFormDefaults,
} from '../channel-form'

const CLIENT_CERT = `-----BEGIN CERTIFICATE-----
MIIBszCCAVmgAwIBAgIU
-----END CERTIFICATE-----`
const CLIENT_KEY = `-----BEGIN EC PRIVATE KEY-----
MHcCAQEEIA
-----END EC PRIVATE KEY-----`

function tlsForm(overrides: Record<string, unknown> = {}) {
  return {
    ...CHANNEL_FORM_DEFAULT_VALUES,
    name: 'mTLS upstream',
    base_url: 'https://upstream.example',
    key: 'test-key',
    models: 'gpt-4o',
    ...overrides,
  }
}

describe('channel mTLS settings', () => {
  test('loads the saved client certificate and key into the form', () => {
    const channel = channelSchema.parse({
      id: 1,
      name: 'mTLS upstream',
      type: 1,
      key: '',
      status: 1,
      models: 'gpt-4o',
      group: 'default',
      created_time: 1,
      test_time: 0,
      response_time: 0,
      balance_updated_time: 0,
      base_url: 'https://upstream.example',
      setting: JSON.stringify({
        tls_insecure_skip_verify: true,
        tls_client_cert: CLIENT_CERT,
        tls_client_key: CLIENT_KEY,
      }),
    })

    const values = transformChannelToFormDefaults(channel)

    expect(values.tls_insecure_skip_verify).toBe(true)
    expect(values.tls_client_cert).toBe(CLIENT_CERT)
    expect(values.tls_client_key).toBe(CLIENT_KEY)
  })

  test('saves trimmed client certificate and key into the channel setting', () => {
    const settings = JSON.parse(
      buildSettingJSON(
        tlsForm({
          tls_client_cert: `  ${CLIENT_CERT}  `,
          tls_client_key: `  ${CLIENT_KEY}  `,
        })
      )
    )

    expect(settings.tls_client_cert).toBe(CLIENT_CERT)
    expect(settings.tls_client_key).toBe(CLIENT_KEY)
  })

  test('omits empty mTLS material from the channel setting', () => {
    const settings = JSON.parse(
      buildSettingJSON(tlsForm({ tls_client_cert: '  ', tls_client_key: '' }))
    )

    expect(settings).not.toHaveProperty('tls_client_cert')
    expect(settings).not.toHaveProperty('tls_client_key')
  })

  test('rejects a client certificate without its private key', () => {
    const result = channelFormSchema.safeParse(
      tlsForm({ tls_client_cert: CLIENT_CERT })
    )

    expect(result.success).toBe(false)
    if (!result.success) {
      const issue = result.error.issues.find(
        (item) => item.path[0] === 'tls_client_key'
      )
      expect(issue?.message).toBe(
        'Client certificate and private key must be provided together'
      )
    }
  })

  test('rejects a private key without its client certificate', () => {
    const result = channelFormSchema.safeParse(
      tlsForm({ tls_client_key: CLIENT_KEY })
    )

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(
        result.error.issues.some((item) => item.path[0] === 'tls_client_cert')
      ).toBe(true)
    }
  })

  test('accepts a matching client certificate and private key pair', () => {
    const result = channelFormSchema.safeParse(
      tlsForm({ tls_client_cert: CLIENT_CERT, tls_client_key: CLIENT_KEY })
    )

    expect(result.success).toBe(true)
  })
})
