package controller

import (
	"errors"
	"net/http"
	"net/url"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/oauth"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
)

// ShibbolethLoginStart is the SP-protected entry point for Shibboleth sign-in.
//
// The reverse proxy configured with the Shibboleth Service Provider intercepts
// this path, authenticates the browser with the identity provider, and forwards
// the asserted attributes as request headers. This handler validates those
// headers, caches the mapped identity in the pending OAuth auth flow, and then
// redirects to the normal frontend OAuth callback. The callback exchanges the
// cached identity for a platform session, which keeps the regular login policy
// (verification, registration rules, audits and group assignment) intact.
func ShibbolethLoginStart(c *gin.Context) {
	if system_setting.GetShibbolethSettings() == nil || !system_setting.GetShibbolethSettings().Enabled {
		shibbolethLoginErrorRedirect(c, "disabled")
		return
	}

	state := strings.TrimSpace(c.Query("state"))
	match := model.AuthFlowMatch{
		Purpose:  model.AuthFlowPurposeOAuth,
		Provider: "shibboleth",
		Intent:   model.AuthFlowIntentLogin,
	}
	flow, err := model.GetAuthFlow(state, match)
	if err != nil {
		shibbolethLoginErrorRedirect(c, "invalid_state")
		return
	}

	identity, err := oauth.ResolveShibbolethIdentity(c)
	if err != nil {
		shibbolethLoginErrorRedirect(c, shibbolethErrorCode(err))
		return
	}

	var payload oauthFlowPayload
	if strings.TrimSpace(flow.Payload) != "" {
		if err := common.UnmarshalJsonStr(flow.Payload, &payload); err != nil {
			shibbolethLoginErrorRedirect(c, "failed")
			return
		}
	}
	payload.Shibboleth = identity
	rawPayload, err := common.Marshal(payload)
	if err != nil {
		shibbolethLoginErrorRedirect(c, "failed")
		return
	}
	if err := model.UpdateAuthFlowPayload(state, match, string(rawPayload)); err != nil {
		shibbolethLoginErrorRedirect(c, "failed")
		return
	}

	params := url.Values{}
	params.Set("code", "shibboleth")
	params.Set("state", state)
	if redirect := shibbolethSafeRedirect(c.Query("redirect")); redirect != "" {
		params.Set("redirect", redirect)
	}
	c.Redirect(http.StatusFound, shibbolethFrontendURL("/oauth/shibboleth?"+params.Encode()))
}

func shibbolethErrorCode(err error) string {
	var authErr *oauth.ShibbolethAuthError
	if errors.As(err, &authErr) && strings.TrimSpace(authErr.Code) != "" {
		return authErr.Code
	}
	return "failed"
}

func shibbolethLoginErrorRedirect(c *gin.Context, code string) {
	params := url.Values{}
	params.Set("shibboleth_error", code)
	c.Redirect(http.StatusFound, shibbolethFrontendURL("/sign-in?"+params.Encode()))
}

func shibbolethFrontendURL(path string) string {
	base := strings.TrimRight(strings.TrimSpace(system_setting.ServerAddress), "/")
	if base == "" {
		return path
	}
	return base + path
}

// shibbolethSafeRedirect only accepts same-origin absolute paths so the login
// flow cannot be used as an open redirect. The frontend applies the same
// validation again before navigating.
func shibbolethSafeRedirect(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || !strings.HasPrefix(raw, "/") || strings.HasPrefix(raw, "//") || strings.ContainsAny(raw, "\r\n") {
		return ""
	}
	return raw
}
