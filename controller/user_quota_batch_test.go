package controller

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func performAdjustUsersQuotaRequest(t *testing.T, role int, body string) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/user/quota", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	c.Set("id", 9999)
	c.Set("role", role)
	c.Set("username", "root-operator")
	c.Set(common.RequestIdKey, "batch-quota-test-request")
	AdjustUsersQuota(c)
	return recorder
}

func TestAdjustUsersQuotaAppliesModeToSelectedUsers(t *testing.T) {
	for _, tc := range []struct {
		name       string
		mode       string
		value      int
		action     string
		wantQuotas []int
	}{
		{"add", "add", 500, "user.quota_add", []int{1500, 2500}},
		{"subtract", "subtract", 300, "user.quota_subtract", []int{700, 1700}},
		{"override", "override", 0, "user.quota_override", []int{0, 0}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			db := setupManageUserTestDB(t)
			createQuotaTestOperator(t, db, common.RoleRootUser)
			users := []model.User{
				{Username: "batch-alice", Role: common.RoleCommonUser, Quota: 1000, AffCode: "batch-alice-aff"},
				{Username: "batch-bob", Role: common.RoleCommonUser, Quota: 2000, AffCode: "batch-bob-aff"},
			}
			for i := range users {
				require.NoError(t, db.Create(&users[i]).Error)
			}

			body := fmt.Sprintf(`{"ids":[%d,%d,%d,12345],"mode":%q,"value":%d}`,
				users[0].Id, users[1].Id, users[0].Id, tc.mode, tc.value)
			recorder := performAdjustUsersQuotaRequest(t, common.RoleRootUser, body)
			assert.Equal(t, http.StatusOK, recorder.Code)
			require.Contains(t, recorder.Body.String(), `"success":true`)
			assert.Contains(t, recorder.Body.String(), `"updated":2`)
			assert.Contains(t, recorder.Body.String(), `"skipped":1`)

			for i := range users {
				var stored model.User
				require.NoError(t, db.First(&stored, users[i].Id).Error)
				assert.Equal(t, tc.wantQuotas[i], stored.Quota)
			}

			logs, total, err := model.GetAllLogs(model.LogFilter{Type: model.LogTypeTopup}, 0, 20)
			require.NoError(t, err)
			assert.EqualValues(t, 2, total)
			require.Len(t, logs, 2)
			wantQuotasByUser := map[int]int{
				users[0].Id: tc.wantQuotas[0],
				users[1].Id: tc.wantQuotas[1],
			}
			for _, log := range logs {
				var other model.AuditOther
				require.NoError(t, common.UnmarshalJsonStr(log.Other, &other))
				require.NotNil(t, other.Op)
				assert.Equal(t, tc.action, other.Op.Action)
				params, err := common.Marshal(other.Op.Params)
				require.NoError(t, err)
				assert.Contains(t, string(params), fmt.Sprintf(`"target_user_id":%d`, log.UserId))
				assert.Contains(t, string(params), fmt.Sprintf(`"to":%d`, wantQuotasByUser[log.UserId]))
				require.NotNil(t, other.AdminInfo)
				assert.Equal(t, 9999, other.AdminInfo.AdminID)
			}

			var audits []model.AuditLog
			require.NoError(t, model.LOG_DB.Order("id asc").Find(&audits).Error)
			require.Len(t, audits, 2)
			for i := range audits {
				assert.Equal(t, tc.action, audits[i].Action)
				assert.True(t, audits[i].Success)
				params, err := common.Marshal(audits[i].Other.Op.Params)
				require.NoError(t, err)
				assert.Contains(t, string(params), fmt.Sprintf(`"target_user_id":%d`, users[i].Id))
				assert.Contains(t, string(params), fmt.Sprintf(`"to":%d`, tc.wantQuotas[i]))
			}
		})
	}
}

func TestAdjustUsersQuotaSkipsHigherRoleUsers(t *testing.T) {
	db := setupManageUserTestDB(t)
	createQuotaTestOperator(t, db, common.RoleAdminUser)
	commonUser := model.User{Username: "batch-common", Role: common.RoleCommonUser, Quota: 1000, AffCode: "batch-common-aff"}
	peerAdmin := model.User{Username: "batch-admin", Role: common.RoleAdminUser, Quota: 1000, AffCode: "batch-admin-aff"}
	rootUser := model.User{Username: "batch-root", Role: common.RoleRootUser, Quota: 1000, AffCode: "batch-root-aff"}
	for _, user := range []*model.User{&commonUser, &peerAdmin, &rootUser} {
		require.NoError(t, db.Create(user).Error)
	}

	body := fmt.Sprintf(`{"ids":[%d,%d,%d],"mode":"add","value":100}`,
		commonUser.Id, peerAdmin.Id, rootUser.Id)
	recorder := performAdjustUsersQuotaRequest(t, common.RoleAdminUser, body)
	assert.Contains(t, recorder.Body.String(), `"success":true`)
	assert.Contains(t, recorder.Body.String(), `"updated":1`)
	assert.Contains(t, recorder.Body.String(), `"skipped":2`)
	assert.Contains(t, recorder.Body.String(), fmt.Sprintf(`"ids":[%d]`, commonUser.Id))

	var commonStored model.User
	require.NoError(t, db.First(&commonStored, commonUser.Id).Error)
	assert.Equal(t, 1100, commonStored.Quota)
	var peerAdminStored model.User
	require.NoError(t, db.First(&peerAdminStored, peerAdmin.Id).Error)
	assert.Equal(t, 1000, peerAdminStored.Quota)
	var rootStored model.User
	require.NoError(t, db.First(&rootStored, rootUser.Id).Error)
	assert.Equal(t, 1000, rootStored.Quota)
}

func TestAdjustUsersQuotaRollsBackWholeBatchOnWalletLimit(t *testing.T) {
	db := setupManageUserTestDB(t)
	createQuotaTestOperator(t, db, common.RoleRootUser)
	nearLimit := model.User{Username: "batch-near-limit", Role: common.RoleCommonUser, Quota: common.MaxWalletQuota, AffCode: "batch-near-limit-aff"}
	normal := model.User{Username: "batch-normal", Role: common.RoleCommonUser, Quota: 1000, AffCode: "batch-normal-aff"}
	require.NoError(t, db.Create(&nearLimit).Error)
	require.NoError(t, db.Create(&normal).Error)

	body := fmt.Sprintf(`{"ids":[%d,%d],"mode":"add","value":1}`, nearLimit.Id, normal.Id)
	recorder := performAdjustUsersQuotaRequest(t, common.RoleRootUser, body)
	assert.Contains(t, recorder.Body.String(), `"success":false`)

	var nearLimitStored model.User
	require.NoError(t, db.First(&nearLimitStored, nearLimit.Id).Error)
	assert.Equal(t, common.MaxWalletQuota, nearLimitStored.Quota)
	var normalStored model.User
	require.NoError(t, db.First(&normalStored, normal.Id).Error)
	assert.Equal(t, 1000, normalStored.Quota)

	var logCount, auditCount int64
	require.NoError(t, model.LOG_DB.Model(&model.Log{}).Count(&logCount).Error)
	require.NoError(t, model.LOG_DB.Model(&model.AuditLog{}).Count(&auditCount).Error)
	assert.Zero(t, logCount)
	assert.EqualValues(t, 1, auditCount)
	var audit model.AuditLog
	require.NoError(t, model.LOG_DB.First(&audit).Error)
	assert.False(t, audit.Success)
	params, err := common.Marshal(audit.Other.Op.Params)
	require.NoError(t, err)
	assert.Contains(t, string(params), `"failure_reason":"quota_limit_exceeded"`)
}

func TestAdjustUsersQuotaRejectsInvalidRequests(t *testing.T) {
	db := setupManageUserTestDB(t)
	createQuotaTestOperator(t, db, common.RoleRootUser)
	user := model.User{Username: "batch-invalid", Role: common.RoleCommonUser, Quota: 1000, AffCode: "batch-invalid-aff"}
	require.NoError(t, db.Create(&user).Error)

	for _, body := range []string{
		`{"ids":[],"mode":"add","value":100}`,
		fmt.Sprintf(`{"ids":[%d],"mode":"add","value":0}`, user.Id),
		fmt.Sprintf(`{"ids":[%d],"mode":"invalid","value":100}`, user.Id),
	} {
		recorder := performAdjustUsersQuotaRequest(t, common.RoleRootUser, body)
		assert.Contains(t, recorder.Body.String(), `"success":false`)
	}
	require.NoError(t, db.First(&user, user.Id).Error)
	assert.Equal(t, 1000, user.Quota)
}
