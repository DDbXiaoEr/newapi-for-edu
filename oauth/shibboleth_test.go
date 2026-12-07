package oauth

import (
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func withShibbolethSettings(t *testing.T, mutate func(*system_setting.ShibbolethSettings)) {
	t.Helper()
	previous := *system_setting.GetShibbolethSettings()
	t.Cleanup(func() {
		*system_setting.GetShibbolethSettings() = previous
	})
	settings := &system_setting.ShibbolethSettings{
		Enabled:                true,
		UserIDHeader:           "Shib-uid",
		UsernameHeader:         "Shib-username",
		DisplayNameHeader:      "Shib-displayName",
		EmailHeader:            "Shib-mail",
		IdentityProviderHeader: "Shib-Identity-Provider",
		TrustedProxies:         "127.0.0.0/8",
	}
	mutate(settings)
	*system_setting.GetShibbolethSettings() = *settings
}

func shibbolethTestContext(headers map[string]string) *gin.Context {
	gin.SetMode(gin.TestMode)
	request := httptest.NewRequest("GET", "/api/user/shibboleth/login", nil)
	request.RemoteAddr = "127.0.0.1:43210"
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	context, _ := gin.CreateTestContext(httptest.NewRecorder())
	context.Request = request
	return context
}

func TestResolveShibbolethIdentityMapsConfiguredHeaders(t *testing.T) {
	withShibbolethSettings(t, func(settings *system_setting.ShibbolethSettings) {})

	identity, err := ResolveShibbolethIdentity(shibbolethTestContext(map[string]string{
		"Shib-uid":                  "u-1001",
		"Shib-username":             "alice",
		"Shib-displayName":          "Alice",
		"Shib-mail":                 "alice@example.edu",
		"Shib-Identity-Provider":    "https://idp.example.edu/idp/shibboleth",
		"Shib-eduPersonAffiliation": "student",
	}))
	require.NoError(t, err)
	assert.Equal(t, "u-1001", identity.ProviderUserID)
	assert.Equal(t, "alice", identity.Username)
	assert.Equal(t, "Alice", identity.DisplayName)
	assert.Equal(t, "alice@example.edu", identity.Email)
	assert.Equal(t, "https://idp.example.edu/idp/shibboleth", identity.IdentityProvider)
	assert.Contains(t, identity.Attributes["shib-edupersonaffiliation"], "student")
	assert.Contains(t, identity.Attributes["uid"], "u-1001")
}

func TestResolveShibbolethIdentityFallsBackToUserIDForUsername(t *testing.T) {
	withShibbolethSettings(t, func(settings *system_setting.ShibbolethSettings) {
		settings.UserIDHeader = "uid"
		settings.UsernameHeader = ""
		settings.DisplayNameHeader = ""
	})

	identity, err := ResolveShibbolethIdentity(shibbolethTestContext(map[string]string{"uid": "u-1002"}))
	require.NoError(t, err)
	assert.Equal(t, "u-1002", identity.Username)
	assert.Equal(t, "u-1002", identity.DisplayName)
}

func TestResolveShibbolethIdentityRejectsUntrustedProxy(t *testing.T) {
	withShibbolethSettings(t, func(settings *system_setting.ShibbolethSettings) {
		settings.TrustedProxies = "10.0.0.0/8"
	})

	context := shibbolethTestContext(map[string]string{"Shib-uid": "u-1001"})
	context.Request.RemoteAddr = "203.0.113.10:5000"
	_, err := ResolveShibbolethIdentity(context)
	var authErr *ShibbolethAuthError
	require.ErrorAs(t, err, &authErr)
	assert.Equal(t, "not_trusted", authErr.Code)
}

func TestResolveShibbolethIdentityEnforcesIdentityProviderAllowlist(t *testing.T) {
	withShibbolethSettings(t, func(settings *system_setting.ShibbolethSettings) {
		settings.AllowedIdentityProviders = "https://idp.example.edu/idp/shibboleth"
	})

	_, err := ResolveShibbolethIdentity(shibbolethTestContext(map[string]string{
		"Shib-uid":               "u-1001",
		"Shib-Identity-Provider": "https://other.example.edu/idp/shibboleth",
	}))
	var authErr *ShibbolethAuthError
	require.ErrorAs(t, err, &authErr)
	assert.Equal(t, "idp_not_allowed", authErr.Code)
}

func TestResolveShibbolethIdentityEnforcesAccessAttribute(t *testing.T) {
	withShibbolethSettings(t, func(settings *system_setting.ShibbolethSettings) {
		settings.AccessAttributeHeader = "Shib-eduPersonAffiliation"
		settings.AccessAttributeValue = "student,staff"
	})

	_, err := ResolveShibbolethIdentity(shibbolethTestContext(map[string]string{
		"Shib-uid":                  "u-1001",
		"Shib-eduPersonAffiliation": "alumni",
	}))
	var authErr *ShibbolethAuthError
	require.ErrorAs(t, err, &authErr)
	assert.Equal(t, "access_denied", authErr.Code)

	identity, err := ResolveShibbolethIdentity(shibbolethTestContext(map[string]string{
		"Shib-uid":                  "u-1001",
		"Shib-eduPersonAffiliation": "staff",
	}))
	require.NoError(t, err)
	assert.Equal(t, "u-1001", identity.ProviderUserID)
}

func TestShibbolethProxyTrusted(t *testing.T) {
	tests := []struct {
		name     string
		remote   string
		proxies  string
		expected bool
	}{
		{name: "loopback accepted by default", remote: "127.0.0.1:1234", proxies: "", expected: true},
		{name: "private address accepted by default", remote: "10.1.2.3:1234", proxies: "", expected: true},
		{name: "public address rejected by default", remote: "8.8.8.8:1234", proxies: "", expected: false},
		{name: "explicit CIDR", remote: "192.0.2.7:1234", proxies: "192.0.2.0/24", expected: true},
		{name: "wildcard", remote: "8.8.8.8:1234", proxies: "*", expected: true},
		{name: "IPv6 loopback", remote: "[::1]:1234", proxies: "::1", expected: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			assert.Equal(t, test.expected, shibbolethProxyTrusted(test.remote, test.proxies))
		})
	}
}
