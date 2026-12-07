package system_setting

import "github.com/QuantumNous/new-api/setting/config"

// ShibbolethSettings configures sign-in through a Shibboleth Service Provider
// (SP). The SP authenticates the browser with the identity provider and forwards
// the asserted attributes as request headers; every mapped attribute below is a
// header name the administrator selects in the authentication settings page.
type ShibbolethSettings struct {
	Enabled                  bool                  `json:"enabled"`
	DisplayName              string                `json:"display_name"`
	UserIDHeader             string                `json:"user_id_header"`
	UsernameHeader           string                `json:"username_header"`
	DisplayNameHeader        string                `json:"display_name_header"`
	EmailHeader              string                `json:"email_header"`
	GroupHeader              string                `json:"group_header"`
	Group                    string                `json:"group"`
	IdentityProviderHeader   string                `json:"identity_provider_header"`
	AllowedIdentityProviders string                `json:"allowed_identity_providers"`
	AccessAttributeHeader    string                `json:"access_attribute_header"`
	AccessAttributeValue     string                `json:"access_attribute_value"`
	TrustedProxies           string                `json:"trusted_proxies"`
	AutoRegister             bool                  `json:"auto_register"`
	DailyQuota               int                   `json:"daily_quota"`
	LogAttributeHeader       string                `json:"log_attribute_header"`
	GroupAssignmentRules     []GroupAssignmentRule `json:"group_assignment_rules"`
}

var defaultShibbolethSettings = ShibbolethSettings{
	DisplayName:            "Shibboleth",
	UserIDHeader:           "Shib-uid",
	DisplayNameHeader:      "Shib-displayName",
	EmailHeader:            "Shib-mail",
	IdentityProviderHeader: "Shib-Identity-Provider",
	TrustedProxies:         "127.0.0.0/8,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7",
	AutoRegister:           true,
}

func init() {
	config.GlobalConfig.Register("shibboleth", &defaultShibbolethSettings)
}

func GetShibbolethSettings() *ShibbolethSettings {
	return &defaultShibbolethSettings
}
