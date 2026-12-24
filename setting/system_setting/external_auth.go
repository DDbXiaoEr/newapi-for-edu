package system_setting

// IsExternalAuthEnabled reports whether an external authentication source
// (LDAP or CAS) is enabled. Credentials and account lifecycle are managed by
// the external system in that case, so platform self-registration must remain
// closed.
func IsExternalAuthEnabled() bool {
	return GetLDAPSettings().Enabled || GetCasSettings().Enabled
}
