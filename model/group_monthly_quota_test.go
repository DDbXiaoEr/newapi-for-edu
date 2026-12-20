package model

import (
	"fmt"
	"testing"

	"github.com/QuantumNous/new-api/common"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func seedGroupMonthlyQuotaUser(t *testing.T, id int, username, group string, status, quota int) {
	t.Helper()
	user := &User{
		Id:          id,
		Username:    username,
		Password:    "unused-password-hash",
		AffCode:     fmt.Sprintf("aff-%s", username),
		Status:      status,
		Group:       group,
		Quota:       quota,
		AuthVersion: 1,
	}
	require.NoError(t, DB.Create(user).Error)
}

func getGroupMonthlyQuotaUser(t *testing.T, id int) User {
	t.Helper()
	var user User
	require.NoError(t, DB.First(&user, "id = ?", id).Error)
	return user
}

func TestGrantGroupMonthlyQuotaCreditsEnabledGroupMembersOncePerMonth(t *testing.T) {
	truncateTables(t)

	seedGroupMonthlyQuotaUser(t, 1, "grant-vip-a", "vip", common.UserStatusEnabled, 1000)
	seedGroupMonthlyQuotaUser(t, 2, "grant-vip-b", "vip", common.UserStatusEnabled, 2000)
	seedGroupMonthlyQuotaUser(t, 3, "grant-vip-disabled", "vip", common.UserStatusDisabled, 0)
	seedGroupMonthlyQuotaUser(t, 4, "grant-default", "default", common.UserStatusEnabled, 0)

	summary, err := GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": 5000, "default": 0})
	require.NoError(t, err)
	assert.Equal(t, "2026-12", summary.Month)
	assert.Equal(t, 1, summary.Groups)
	assert.Equal(t, 2, summary.GrantedUsers)
	assert.Zero(t, summary.SkippedUsers)
	assert.Zero(t, summary.FailedUsers)
	assert.Equal(t, int64(10000), summary.TotalQuota)

	assert.Equal(t, 6000, getGroupMonthlyQuotaUser(t, 1).Quota)
	assert.Equal(t, 7000, getGroupMonthlyQuotaUser(t, 2).Quota)
	assert.Equal(t, 0, getGroupMonthlyQuotaUser(t, 3).Quota)
	assert.Equal(t, 0, getGroupMonthlyQuotaUser(t, 4).Quota)

	var grants []GroupMonthlyQuotaGrant
	require.NoError(t, DB.Order("user_id ASC").Find(&grants).Error)
	require.Len(t, grants, 2)
	assert.Equal(t, 1, grants[0].UserId)
	assert.Equal(t, "vip", grants[0].GroupName)
	assert.Equal(t, "2026-12", grants[0].GrantMonth)
	assert.Equal(t, 5000, grants[0].Quota)

	again, err := GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": 5000})
	require.NoError(t, err)
	assert.Zero(t, again.GrantedUsers)
	assert.Equal(t, 6000, getGroupMonthlyQuotaUser(t, 1).Quota)
	assert.Equal(t, 7000, getGroupMonthlyQuotaUser(t, 2).Quota)

	seedGroupMonthlyQuotaUser(t, 5, "grant-vip-new", "vip", common.UserStatusEnabled, 0)
	withNewMember, err := GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": 5000})
	require.NoError(t, err)
	assert.Equal(t, 1, withNewMember.GrantedUsers)
	assert.Equal(t, 5000, getGroupMonthlyQuotaUser(t, 5).Quota)

	nextMonth, err := GrantGroupMonthlyQuota("2027-01", map[string]int{"vip": 5000})
	require.NoError(t, err)
	assert.Equal(t, 3, nextMonth.GrantedUsers)
	assert.Equal(t, 11000, getGroupMonthlyQuotaUser(t, 1).Quota)
	assert.Equal(t, 12000, getGroupMonthlyQuotaUser(t, 2).Quota)
	assert.Equal(t, 10000, getGroupMonthlyQuotaUser(t, 5).Quota)
}

func TestGrantGroupMonthlyQuotaDoesNotGrantTwiceAfterGroupChange(t *testing.T) {
	truncateTables(t)

	seedGroupMonthlyQuotaUser(t, 1, "grant-mover", "vip", common.UserStatusEnabled, 0)
	summary, err := GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": 3000})
	require.NoError(t, err)
	assert.Equal(t, 1, summary.GrantedUsers)

	require.NoError(t, DB.Model(&User{}).Where("id = ?", 1).Update(commonGroupCol, "default").Error)
	moved, err := GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": 3000, "default": 8000})
	require.NoError(t, err)
	assert.Zero(t, moved.GrantedUsers)
	assert.Equal(t, 3000, getGroupMonthlyQuotaUser(t, 1).Quota)

	var grant GroupMonthlyQuotaGrant
	require.NoError(t, DB.Where("user_id = ? AND grant_month = ?", 1, "2026-12").First(&grant).Error)
	assert.Equal(t, "vip", grant.GroupName)
	assert.Equal(t, 3000, grant.Quota)
}

func TestGrantGroupMonthlyQuotaSkipsWalletOverflowWithoutGrantRecord(t *testing.T) {
	truncateTables(t)

	seedGroupMonthlyQuotaUser(t, 1, "grant-overflow", "vip", common.UserStatusEnabled, common.MaxWalletQuota-10)
	seedGroupMonthlyQuotaUser(t, 2, "grant-normal", "vip", common.UserStatusEnabled, 0)

	summary, err := GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": 100})
	require.NoError(t, err)
	assert.Equal(t, 1, summary.GrantedUsers)
	assert.Equal(t, 1, summary.FailedUsers)
	assert.Equal(t, int64(100), summary.TotalQuota)
	assert.Equal(t, common.MaxWalletQuota-10, getGroupMonthlyQuotaUser(t, 1).Quota)
	assert.Equal(t, 100, getGroupMonthlyQuotaUser(t, 2).Quota)

	var count int64
	require.NoError(t, DB.Model(&GroupMonthlyQuotaGrant{}).Where("user_id = ?", 1).Count(&count).Error)
	assert.Zero(t, count)
}

func TestGrantGroupMonthlyQuotaRejectsInvalidMonthAndQuota(t *testing.T) {
	_, err := GrantGroupMonthlyQuota("2026-13", map[string]int{"vip": 100})
	require.Error(t, err)
	_, err = GrantGroupMonthlyQuota("2026-12", map[string]int{"vip": common.MaxWalletQuota + 1})
	require.Error(t, err)
}
