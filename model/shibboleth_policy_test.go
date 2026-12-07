package model

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func createShibbolethPolicyUser(t *testing.T, username string) *User {
	t.Helper()
	user := &User{
		Username:     username,
		Password:     "unused-password-hash",
		Role:         common.RoleCommonUser,
		Status:       common.UserStatusEnabled,
		Group:        "default",
		AuthVersion:  1,
		ShibbolethId: "sp-" + username,
		AffCode:      "aff-" + username,
	}
	require.NoError(t, DB.Create(user).Error)
	return user
}

func TestEnsureShibbolethManagedTokenKeepsExactlyOneKey(t *testing.T) {
	truncateTables(t)
	user := createShibbolethPolicyUser(t, "sp-token-user")
	now := time.Now().Unix()

	custom := &Token{UserId: user.Id, Name: "custom", Key: "custom-key-1", Status: common.TokenStatusEnabled, CreatedTime: now, AccessedTime: now, ExpiredTime: -1}
	require.NoError(t, DB.Create(custom).Error)

	managed, err := EnsureShibbolethManagedToken(user.Id, ShibbolethManagedTokenName, "default", now)
	require.NoError(t, err)
	require.NotNil(t, managed)
	assert.Equal(t, TokenManagedByShibboleth, managed.ManagedBy)
	assert.Equal(t, now+ShibbolethManagedTokenLifetime, managed.ExpiredTime)
	assert.True(t, managed.UnlimitedQuota)

	var deleted int64
	require.NoError(t, DB.Unscoped().Model(&Token{}).Where("id = ? AND deleted_at IS NOT NULL", custom.Id).Count(&deleted).Error)
	assert.EqualValues(t, 1, deleted)

	again, err := EnsureShibbolethManagedToken(user.Id, ShibbolethManagedTokenName, "default", now+10)
	require.NoError(t, err)
	assert.Equal(t, managed.Id, again.Id)

	secondCustom := &Token{UserId: user.Id, Name: "custom-2", Key: "custom-key-2", Status: common.TokenStatusEnabled, CreatedTime: now, AccessedTime: now, ExpiredTime: -1}
	require.NoError(t, DB.Create(secondCustom).Error)
	_, err = EnsureShibbolethManagedToken(user.Id, ShibbolethManagedTokenName, "default", now+20)
	require.NoError(t, err)
	require.NoError(t, DB.Unscoped().Model(&Token{}).Where("id = ? AND deleted_at IS NOT NULL", secondCustom.Id).Count(&deleted).Error)
	assert.EqualValues(t, 1, deleted)

	var active int64
	require.NoError(t, DB.Model(&Token{}).Where("user_id = ?", user.Id).Count(&active).Error)
	assert.EqualValues(t, 1, active)
}

func TestRenewShibbolethManagedTokenExtendsOneWeek(t *testing.T) {
	truncateTables(t)
	user := createShibbolethPolicyUser(t, "sp-renew-user")
	now := time.Now().Unix()

	managed, err := EnsureShibbolethManagedToken(user.Id, ShibbolethManagedTokenName, "default", now)
	require.NoError(t, err)
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", managed.Id).Updates(map[string]any{
		"expired_time": now + 60,
		"status":       common.TokenStatusExpired,
	}).Error)

	renewed, err := RenewShibbolethManagedToken(user.Id, now)
	require.NoError(t, err)
	assert.Equal(t, now+ShibbolethManagedTokenLifetime, renewed.ExpiredTime)
	assert.Equal(t, common.TokenStatusEnabled, renewed.Status)
	assert.Equal(t, managed.Id, renewed.Id)
}

func TestConsumeLogRecordsShibbolethAttributeAndDailyUsage(t *testing.T) {
	truncateTables(t)
	gin.SetMode(gin.TestMode)
	user := createShibbolethPolicyUser(t, "sp-log-user")
	user.ShibbolethAttributeName = "Shib-uid"
	user.ShibbolethAttributeValue = "student-42"
	require.NoError(t, DB.Model(&User{}).Where("id = ?", user.Id).Updates(map[string]any{
		"shibboleth_attribute_name":  user.ShibbolethAttributeName,
		"shibboleth_attribute_value": user.ShibbolethAttributeValue,
	}).Error)

	previous := *system_setting.GetShibbolethSettings()
	t.Cleanup(func() { *system_setting.GetShibbolethSettings() = previous })
	*system_setting.GetShibbolethSettings() = system_setting.ShibbolethSettings{
		Enabled:            true,
		DailyQuota:         100,
		LogAttributeHeader: "Shib-uid",
	}

	context, _ := gin.CreateTestContext(httptest.NewRecorder())
	context.Request = httptest.NewRequest("POST", "/v1/chat/completions", strings.NewReader("{}"))
	context.Set("username", user.Username)
	RecordConsumeLog(context, user.Id, RecordConsumeLogParams{Quota: 25, Content: "test"})

	var log Log
	require.NoError(t, DB.Where("user_id = ?", user.Id).Order("id desc").First(&log).Error)
	assert.Contains(t, log.Other, `"shibboleth_attribute_name":"Shib-uid"`)
	assert.Contains(t, log.Other, `"shibboleth_attribute_value":"student-42"`)

	used, err := GetUserDailyUsedQuota(user.Id, time.Now())
	require.NoError(t, err)
	assert.Equal(t, 25, used)
}

func TestUserDailyUsageAccumulatesAndClampsRefunds(t *testing.T) {
	truncateTables(t)
	at := time.Now()
	require.NoError(t, AddUserDailyUsage(42, 50, at))
	require.NoError(t, AddUserDailyUsage(42, 30, at))
	require.NoError(t, AddUserDailyUsage(42, -20, at))
	used, err := GetUserDailyUsedQuota(42, at)
	require.NoError(t, err)
	assert.Equal(t, 60, used)

	require.NoError(t, AddUserDailyUsage(42, -1000, at))
	used, err = GetUserDailyUsedQuota(42, at)
	require.NoError(t, err)
	assert.Equal(t, 0, used)

	nextDay, err := GetUserDailyUsedQuota(42, at.Add(24*time.Hour))
	require.NoError(t, err)
	assert.Equal(t, 0, nextDay)
}
