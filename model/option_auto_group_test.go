package model

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestValidateOptionValueRejectsInvalidMaxTokenAutoGroups(t *testing.T) {
	for _, value := range []string{"", "0", "-1", "1.5", "invalid"} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, validateOptionValue("MaxTokenAutoGroups", value))
		})
	}
	require.NoError(t, validateOptionValue("MaxTokenAutoGroups", "999999"))
}

func TestValidateOptionValueValidatesGroupMaxUserTokens(t *testing.T) {
	for _, value := range []string{"", "[]", `{"default":-1}`, `{"default":1.5}`, `{"default":"2"}`} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, validateOptionValue("group_ratio_setting.group_max_user_tokens", value))
		})
	}
	for _, value := range []string{"{}", `{"default":0}`, `{"default":10,"vip":20}`} {
		t.Run(value, func(t *testing.T) {
			require.NoError(t, validateOptionValue("group_ratio_setting.group_max_user_tokens", value))
		})
	}
}

func TestValidateOptionValueValidatesGroupMonthlyQuota(t *testing.T) {
	for _, value := range []string{"", "null", "[]", `{"default":-1}`, `{"default":1.5}`, `{"default":"2"}`} {
		t.Run(value, func(t *testing.T) {
			assert.Error(t, validateOptionValue("group_ratio_setting.group_monthly_quota", value))
		})
	}
	for _, value := range []string{"{}", `{"default":0}`, `{"default":5000,"vip":10000}`} {
		t.Run(value, func(t *testing.T) {
			require.NoError(t, validateOptionValue("group_ratio_setting.group_monthly_quota", value))
		})
	}
}
