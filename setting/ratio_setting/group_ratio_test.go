package ratio_setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestGroupMaxUserTokens(t *testing.T) {
	original := GroupMaxUserTokens2JSONString()
	t.Cleanup(func() {
		require.NoError(t, UpdateGroupMaxUserTokensByJSONString(original))
	})

	require.NoError(t, UpdateGroupMaxUserTokensByJSONString(`{"default":10,"vip":0}`))
	assert.Equal(t, 10, GetGroupMaxUserTokens("default"))
	assert.Equal(t, 0, GetGroupMaxUserTokens("vip"))
	assert.Equal(t, 0, GetGroupMaxUserTokens("missing"))
	assert.Equal(t, 0, GetGroupMaxUserTokens(""))
}

func TestValidateGroupMaxUserTokensJSONString(t *testing.T) {
	for _, value := range []string{"", "[]", `{"default":-1}`, `{"default":1.5}`, `{"default":"2"}`} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, ValidateGroupMaxUserTokensJSONString(value))
		})
	}
	for _, value := range []string{"{}", `{"default":0}`, `{"default":10,"vip":20}`} {
		t.Run(value, func(t *testing.T) {
			require.NoError(t, ValidateGroupMaxUserTokensJSONString(value))
		})
	}
}

func TestGroupMonthlyQuota(t *testing.T) {
	original := GroupMonthlyQuota2JSONString()
	t.Cleanup(func() {
		require.NoError(t, UpdateGroupMonthlyQuotaByJSONString(original))
	})

	require.NoError(t, UpdateGroupMonthlyQuotaByJSONString(`{"default":5000,"vip":0}`))
	assert.Equal(t, 5000, GetGroupMonthlyQuota("default"))
	assert.Equal(t, 0, GetGroupMonthlyQuota("vip"))
	assert.Equal(t, 0, GetGroupMonthlyQuota("missing"))
	assert.Equal(t, 0, GetGroupMonthlyQuota(""))
	assert.Equal(t, map[string]int{"default": 5000, "vip": 0}, GetGroupMonthlyQuotaCopy())
}

func TestValidateGroupMonthlyQuotaJSONString(t *testing.T) {
	for _, value := range []string{"", "null", "[]", `{"default":-1}`, `{"default":1.5}`, `{"default":"2"}`, `{"default":9007199254740992}`} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, ValidateGroupMonthlyQuotaJSONString(value))
		})
	}
	for _, value := range []string{"{}", `{"default":0}`, `{"default":5000,"vip":10000}`} {
		t.Run(value, func(t *testing.T) {
			require.NoError(t, ValidateGroupMonthlyQuotaJSONString(value))
		})
	}
}
