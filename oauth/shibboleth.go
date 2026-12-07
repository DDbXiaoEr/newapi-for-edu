package oauth

import (
	"context"
	"net"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
)

func init() {
	Register("shibboleth", &ShibbolethProvider{})
}

// ShibbolethProvider signs users in with the attributes a Shibboleth Service
// Provider injects into the request headers after the identity provider has
// authenticated the browser.
type ShibbolethProvider struct{}

// ShibbolethIdentity is the mapped, server-validated result of a Shibboleth SP
// assertion. It is cached in the OAuth auth flow between the SP-protected start
// request and the browser callback so the callback never has to trust headers.
type ShibbolethIdentity struct {
	ProviderUserID    string              `json:"provider_user_id"`
	Username          string              `json:"username"`
	DisplayName       string              `json:"display_name"`
	Email             string              `json:"email"`
	IdentityProvider  string              `json:"identity_provider,omitempty"`
	LogAttributeName  string              `json:"log_attribute_name,omitempty"`
	LogAttributeValue string              `json:"log_attribute_value,omitempty"`
	Attributes        map[string][]string `json:"attributes,omitempty"`
}

// ShibbolethAuthError carries a stable code for browser redirects and an i18n
// key for API responses.
type ShibbolethAuthError struct {
	Code   string
	MsgKey string
}

func (e *ShibbolethAuthError) Error() string {
	if e == nil {
		return "shibboleth authentication failed"
	}
	return "shibboleth authentication failed: " + e.Code
}

func (p *ShibbolethProvider) GetName() string {
	return "Shibboleth"
}

func (p *ShibbolethProvider) IsEnabled() bool {
	return system_setting.GetShibbolethSettings().Enabled
}

// ResolveShibbolethIdentity validates the request came from a trusted SP and
// maps the configured headers onto platform user attributes.
func ResolveShibbolethIdentity(c *gin.Context) (*ShibbolethIdentity, error) {
	settings := system_setting.GetShibbolethSettings()
	if settings == nil || !settings.Enabled {
		return nil, &ShibbolethAuthError{Code: "disabled", MsgKey: i18n.MsgOAuthNotEnabled}
	}
	if c == nil || c.Request == nil {
		return nil, &ShibbolethAuthError{Code: "failed", MsgKey: i18n.MsgOAuthShibbolethInvalidResponse}
	}
	if !shibbolethProxyTrusted(c.Request.RemoteAddr, settings.TrustedProxies) {
		return nil, &ShibbolethAuthError{Code: "not_trusted", MsgKey: i18n.MsgOAuthShibbolethUntrustedProxy}
	}

	headers := c.Request.Header
	identityProvider := strings.TrimSpace(headers.Get(settings.IdentityProviderHeader))
	allowedIDPs := splitList(settings.AllowedIdentityProviders)
	if len(allowedIDPs) > 0 && !containsFold(allowedIDPs, identityProvider) {
		return nil, &ShibbolethAuthError{Code: "idp_not_allowed", MsgKey: i18n.MsgOAuthShibbolethIDPDenied}
	}

	userID := strings.TrimSpace(headers.Get(settings.UserIDHeader))
	if userID == "" {
		return nil, &ShibbolethAuthError{Code: "missing_user_id", MsgKey: i18n.MsgOAuthShibbolethMissingUserID}
	}

	username := strings.TrimSpace(headers.Get(settings.UsernameHeader))
	if username == "" {
		username = userID
	}
	displayName := strings.TrimSpace(headers.Get(settings.DisplayNameHeader))
	if displayName == "" {
		displayName = username
	}
	email := strings.TrimSpace(headers.Get(settings.EmailHeader))

	attributes := collectShibbolethAttributes(headers)
	addShibbolethAttribute(attributes, "username", username)
	addShibbolethAttribute(attributes, "uid", userID)
	addShibbolethAttribute(attributes, "displayname", displayName)
	addShibbolethAttribute(attributes, "cn", displayName)
	addShibbolethAttribute(attributes, "mail", email)
	addShibbolethAttribute(attributes, "email", email)

	if required := splitList(settings.AccessAttributeValue); strings.TrimSpace(settings.AccessAttributeHeader) != "" {
		values := splitHeaderValues(headers.Values(settings.AccessAttributeHeader))
		if len(values) == 0 || (len(required) > 0 && !containsAnyFold(values, required)) {
			return nil, &ShibbolethAuthError{Code: "access_denied", MsgKey: i18n.MsgOAuthShibbolethAccessDenied}
		}
	}

	logAttributeName := strings.TrimSpace(settings.LogAttributeHeader)
	logAttributeValue := ""
	if logAttributeName != "" {
		logAttributeValue = strings.TrimSpace(headers.Get(logAttributeName))
		if logAttributeValue == "" {
			if values := attributes[strings.ToLower(logAttributeName)]; len(values) > 0 {
				logAttributeValue = values[0]
			}
		}
	}

	return &ShibbolethIdentity{
		ProviderUserID:    userID,
		Username:          username,
		DisplayName:       displayName,
		Email:             email,
		IdentityProvider:  identityProvider,
		LogAttributeName:  logAttributeName,
		LogAttributeValue: logAttributeValue,
		Attributes:        attributes,
	}, nil
}

// ExchangeToken recovers the identity cached by the SP-protected start request.
// The browser callback itself is a same-origin XHR and therefore does not carry
// the SP headers.
func (p *ShibbolethProvider) ExchangeToken(ctx context.Context, code string, c *gin.Context) (*OAuthToken, error) {
	identity, err := shibbolethIdentityFromFlow(c)
	if err != nil {
		return nil, err
	}
	if identity == nil {
		return nil, &ShibbolethAuthError{Code: "failed", MsgKey: i18n.MsgOAuthShibbolethNotConfigured}
	}
	raw, err := common.Marshal(identity)
	if err != nil {
		return nil, &ShibbolethAuthError{Code: "failed", MsgKey: i18n.MsgOAuthShibbolethInvalidResponse}
	}
	return &OAuthToken{
		AccessToken: code,
		TokenType:   "shibboleth",
		IDToken:     string(raw),
	}, nil
}

func (p *ShibbolethProvider) GetUserInfo(ctx context.Context, token *OAuthToken) (*OAuthUser, error) {
	if token == nil || strings.TrimSpace(token.IDToken) == "" {
		return nil, &ShibbolethAuthError{Code: "failed", MsgKey: i18n.MsgOAuthShibbolethNotConfigured}
	}
	var identity ShibbolethIdentity
	if err := common.UnmarshalJsonStr(token.IDToken, &identity); err != nil {
		return nil, &ShibbolethAuthError{Code: "failed", MsgKey: i18n.MsgOAuthShibbolethInvalidResponse}
	}
	if strings.TrimSpace(identity.ProviderUserID) == "" {
		return nil, &ShibbolethAuthError{Code: "missing_user_id", MsgKey: i18n.MsgOAuthShibbolethMissingUserID}
	}
	return &OAuthUser{
		ProviderUserID: identity.ProviderUserID,
		Username:       identity.Username,
		DisplayName:    identity.DisplayName,
		Email:          identity.Email,
		Extra: map[string]any{
			"attributes":          identity.Attributes,
			"log_attribute_name":  identity.LogAttributeName,
			"log_attribute_value": identity.LogAttributeValue,
		},
	}, nil
}

func (p *ShibbolethProvider) IsUserIDTaken(providerUserID string) bool {
	return model.IsShibbolethIdAlreadyTaken(providerUserID)
}

func (p *ShibbolethProvider) FillUserByProviderID(user *model.User, providerUserID string) error {
	user.ShibbolethId = providerUserID
	return user.FillUserByShibbolethId()
}

func (p *ShibbolethProvider) SetProviderUserID(user *model.User, providerUserID string) {
	user.ShibbolethId = providerUserID
}

func (p *ShibbolethProvider) GetProviderPrefix() string {
	return "shibboleth_"
}

// ProviderUserIDColumn returns the users-table column storing the Shibboleth
// user ID.
func (p *ShibbolethProvider) ProviderUserIDColumn() string {
	return "shibboleth_id"
}

func shibbolethIdentityFromFlow(c *gin.Context) (*ShibbolethIdentity, error) {
	if c == nil {
		return nil, nil
	}
	state := strings.TrimSpace(c.Query("state"))
	if state == "" {
		return nil, nil
	}
	flow, err := model.GetAuthFlow(state, model.AuthFlowMatch{
		Purpose:  model.AuthFlowPurposeOAuth,
		Provider: "shibboleth",
	})
	if err != nil {
		return nil, &ShibbolethAuthError{Code: "invalid_state", MsgKey: i18n.MsgOAuthStateInvalid}
	}
	if strings.TrimSpace(flow.Payload) == "" {
		return nil, nil
	}
	var payload struct {
		Shibboleth *ShibbolethIdentity `json:"shibboleth,omitempty"`
	}
	if err := common.UnmarshalJsonStr(flow.Payload, &payload); err != nil {
		return nil, &ShibbolethAuthError{Code: "failed", MsgKey: i18n.MsgOAuthShibbolethInvalidResponse}
	}
	return payload.Shibboleth, nil
}

func shibbolethProxyTrusted(remoteAddr string, rawProxies string) bool {
	host := strings.TrimSpace(remoteAddr)
	if parsedHost, _, err := net.SplitHostPort(host); err == nil {
		host = parsedHost
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	if ip == nil {
		return false
	}
	rawProxies = strings.TrimSpace(rawProxies)
	if rawProxies == "*" {
		return true
	}
	if rawProxies == "" {
		return common.IsPrivateIP(ip)
	}
	return common.IsIpInCIDRList(ip, splitList(rawProxies))
}

func splitList(raw string) []string {
	parts := strings.Split(raw, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		if value := strings.TrimSpace(part); value != "" {
			result = append(result, value)
		}
	}
	return result
}

func containsFold(values []string, target string) bool {
	normalized := strings.TrimSpace(target)
	if normalized == "" {
		return false
	}
	for _, value := range values {
		if strings.EqualFold(strings.TrimSpace(value), normalized) {
			return true
		}
	}
	return false
}

func containsAnyFold(values []string, targets []string) bool {
	for _, target := range targets {
		if containsFold(values, target) {
			return true
		}
	}
	return false
}

func splitHeaderValues(rawValues []string) []string {
	result := make([]string, 0, len(rawValues))
	for _, raw := range rawValues {
		for _, part := range strings.Split(raw, ",") {
			if value := strings.TrimSpace(part); value != "" {
				result = append(result, value)
			}
		}
	}
	return result
}

func collectShibbolethAttributes(headers map[string][]string) map[string][]string {
	attributes := make(map[string][]string)
	for name, values := range headers {
		normalized := strings.ToLower(strings.TrimSpace(name))
		if normalized == "" || isSensitiveShibbolethHeader(normalized) {
			continue
		}
		for _, value := range splitHeaderValues(values) {
			addShibbolethAttribute(attributes, normalized, value)
		}
	}
	return attributes
}

func addShibbolethAttribute(attributes map[string][]string, name string, value string) {
	name = strings.ToLower(strings.TrimSpace(name))
	value = strings.TrimSpace(value)
	if name == "" || value == "" {
		return
	}
	for _, existing := range attributes[name] {
		if existing == value {
			return
		}
	}
	attributes[name] = append(attributes[name], value)
}

func isSensitiveShibbolethHeader(name string) bool {
	switch name {
	case "authorization", "cookie", "proxy-authorization", "set-cookie",
		"forwarded", "x-real-ip", "x-api-key":
		return true
	}
	return strings.HasPrefix(name, "x-forwarded-")
}
