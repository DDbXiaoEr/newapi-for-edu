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

/** Error codes the Shibboleth start endpoint may put on the sign-in URL. */
export const SHIBBOLETH_ERROR_KEYS: Record<string, string> = {
  disabled: 'Shibboleth login is not enabled',
  invalid_state: 'Your sign-in session has expired. Please try again.',
  not_trusted:
    'Shibboleth login did not reach the platform through a trusted proxy.',
  idp_not_allowed: 'Your identity provider is not allowed to sign in here.',
  missing_user_id: 'Shibboleth did not provide the required user ID header.',
  access_denied: 'You are not allowed to sign in with Shibboleth.',
  failed:
    'Shibboleth login failed. Please try again or contact your administrator.',
}

export function shibbolethErrorKey(code?: string): string | undefined {
  if (!code) return undefined
  return SHIBBOLETH_ERROR_KEYS[code]
}

/**
 * Build the SP-protected entry URL. The Shibboleth Service Provider must
 * intercept this path and inject the configured attribute headers.
 */
export function buildShibbolethLoginPath(
  state: string,
  redirectTo?: string
): string {
  const params = new URLSearchParams({ state })
  if (redirectTo) {
    params.set('redirect', redirectTo)
  }
  return `/api/user/shibboleth/login?${params.toString()}`
}
