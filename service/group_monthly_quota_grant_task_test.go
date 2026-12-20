package service

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRunGroupMonthlyQuotaGrantOnceUsesConfiguredGroupQuota(t *testing.T) {
	truncate(t)

	original := ratio_setting.GroupMonthlyQuota2JSONString()
	t.Cleanup(func() {
		require.NoError(t, ratio_setting.UpdateGroupMonthlyQuotaByJSONString(original))
	})
	require.NoError(t, ratio_setting.UpdateGroupMonthlyQuotaByJSONString(`{"vip":2500,"free":0}`))

	require.NoError(t, model.DB.Create(&model.User{
		Id: 101, Username: "monthly-grant-vip", Password: "unused", AffCode: "monthly-grant-aff-vip",
		Status: common.UserStatusEnabled, Group: "vip", Quota: 100, AuthVersion: 1,
	}).Error)
	require.NoError(t, model.DB.Create(&model.User{
		Id: 102, Username: "monthly-grant-free", Password: "unused", AffCode: "monthly-grant-aff-free",
		Status: common.UserStatusEnabled, Group: "free", Quota: 0, AuthVersion: 1,
	}).Error)

	summary, err := RunGroupMonthlyQuotaGrantOnce(time.Date(2026, 12, 1, 0, 5, 0, 0, time.Local))
	require.NoError(t, err)
	assert.Equal(t, "2026-12", summary.Month)
	assert.Equal(t, 1, summary.Groups)
	assert.Equal(t, 1, summary.GrantedUsers)
	assert.Equal(t, int64(2500), summary.TotalQuota)

	var vipUser model.User
	require.NoError(t, model.DB.First(&vipUser, 101).Error)
	assert.Equal(t, 2600, vipUser.Quota)
	var freeUser model.User
	require.NoError(t, model.DB.First(&freeUser, 102).Error)
	assert.Zero(t, freeUser.Quota)

	var grant model.GroupMonthlyQuotaGrant
	require.NoError(t, model.DB.Where("user_id = ?", 101).First(&grant).Error)
	assert.Equal(t, "2026-12", grant.GrantMonth)
	assert.Equal(t, "vip", grant.GroupName)
	assert.Equal(t, 2500, grant.Quota)
}

func TestRunGroupMonthlyQuotaGrantOnceNoConfiguredGroups(t *testing.T) {
	truncate(t)

	original := ratio_setting.GroupMonthlyQuota2JSONString()
	t.Cleanup(func() {
		require.NoError(t, ratio_setting.UpdateGroupMonthlyQuotaByJSONString(original))
	})
	require.NoError(t, ratio_setting.UpdateGroupMonthlyQuotaByJSONString(`{}`))

	summary, err := RunGroupMonthlyQuotaGrantOnce(time.Date(2026, 12, 1, 0, 0, 0, 0, time.Local))
	require.NoError(t, err)
	assert.Equal(t, "2026-12", summary.Month)
	assert.Zero(t, summary.Groups)
	assert.Zero(t, summary.GrantedUsers)
}
