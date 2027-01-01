package controller

import (
	"errors"
	"net/http"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func userQuotaAdjustmentAction(mode string) string {
	switch mode {
	case "add":
		return "user.quota_add"
	case "subtract":
		return "user.quota_subtract"
	case "override":
		return "user.quota_override"
	default:
		return "generic"
	}
}

func respondUserQuotaAdjustmentError(c *gin.Context, mode string, value int, err error, params model.AuditFields) {
	switch {
	case errors.Is(err, model.ErrInvalidUserQuotaAdjustment):
		params["failure_reason"] = "invalid_parameters"
		if (mode == "add" || mode == "subtract") && value <= 0 {
			common.ApiErrorI18n(c, i18n.MsgUserQuotaChangeZero)
		} else {
			common.ApiErrorI18n(c, i18n.MsgInvalidParams)
		}
	case errors.Is(err, model.ErrUserQuotaPermission):
		params["failure_reason"] = "permission_denied"
		common.ApiErrorI18n(c, i18n.MsgUserNoPermissionHigherLevel)
	case errors.Is(err, gorm.ErrRecordNotFound):
		params["failure_reason"] = "target_not_found"
		common.ApiErrorI18n(c, i18n.MsgUserNotExists)
	case errors.Is(err, model.ErrWalletQuotaLimitExceeded):
		params["failure_reason"] = "quota_limit_exceeded"
		common.ApiError(c, err)
	default:
		params["failure_reason"] = "database_error"
		common.ApiError(c, err)
	}
}

func recordUserQuotaAdjustmentAudit(c *gin.Context, action string, adjustment model.UserQuotaAdjustment, mode string, requestedQuota int) {
	params := model.AuditFields{
		"target_user_id":  adjustment.UserID,
		"target_username": adjustment.Username,
		"mode":            mode,
		"requested_quota": requestedQuota,
		"from":            adjustment.Before,
		"to":              adjustment.After,
	}
	if mode != "override" {
		params["quota"] = requestedQuota
	}
	content := auditContentEN(action, params)
	model.RecordOperationAuditLog(c.GetInt("id"), c.GetInt("role"), content, c.ClientIP(), action, params,
		auditOperatorInfo(c), &model.AuditRequestInfo{
			Method: c.Request.Method, Route: c.FullPath(), Status: c.Writer.Status(), Success: true,
		}, c)
	model.RecordLogWithAdminInfo(adjustment.UserID, model.LogTypeTopup,
		content, auditOperatorInfo(c), &model.AuditOperation{Action: action, Params: params}, c)
}

func manageUserQuota(c *gin.Context, req ManageRequest) {
	action := userQuotaAdjustmentAction(req.Mode)
	params := model.AuditFields{
		"target_user_id":  req.Id,
		"mode":            req.Mode,
		"requested_quota": req.Value,
	}
	if action == "generic" {
		params["action"] = "add_quota"
		params["method"] = c.Request.Method
		params["route"] = c.FullPath()
	}
	success := false
	defer func() {
		content := auditContentEN(action, params)
		if !success {
			// Failed requests have no committed balance changes to render.
			content = "Failed user quota adjustment"
		}
		model.RecordOperationAuditLog(c.GetInt("id"), c.GetInt("role"), content, c.ClientIP(), action, params,
			auditOperatorInfo(c), &model.AuditRequestInfo{
				Method: c.Request.Method, Route: c.FullPath(), Status: c.Writer.Status(), Success: success,
			}, c)
		markAuditLogged(c)
	}()

	adjustment, err := model.AdjustUserQuota(req.Id, c.GetInt("role"), req.Mode, req.Value)
	if err != nil {
		respondUserQuotaAdjustmentError(c, req.Mode, req.Value, err, params)
		return
	}

	params["target_username"] = adjustment.Username
	params["from"] = adjustment.Before
	params["to"] = adjustment.After
	if req.Mode != "override" {
		params["quota"] = req.Value
	}
	success = true
	operation := model.AuditOperation{Action: action, Params: params}
	model.RecordLogWithAdminInfo(adjustment.UserID, model.LogTypeTopup,
		auditContentEN(action, params), auditOperatorInfo(c), &operation, c)
	c.JSON(http.StatusOK, gin.H{"success": true, "message": ""})
}

type AdjustUsersQuotaRequest struct {
	Ids   []int  `json:"ids"`
	Mode  string `json:"mode"`
	Value int    `json:"value"`
}

func AdjustUsersQuota(c *gin.Context) {
	var req AdjustUsersQuotaRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorI18n(c, i18n.MsgInvalidParams)
		return
	}
	if len(req.Ids) == 0 {
		common.ApiErrorI18n(c, i18n.MsgInvalidParams)
		return
	}
	if len(req.Ids) > model.MaxBatchAdjustUsersQuota {
		common.ApiErrorI18n(c, i18n.MsgBatchTooMany)
		return
	}

	action := userQuotaAdjustmentAction(req.Mode)
	params := model.AuditFields{
		"mode":            req.Mode,
		"requested_quota": req.Value,
		"requested_ids":   append([]int{}, req.Ids[:min(len(req.Ids), 100)]...),
		"total":           len(req.Ids),
	}
	if len(req.Ids) > 100 {
		params["requested_ids_truncated"] = true
	}
	if action == "generic" {
		params["action"] = "add_quota"
		params["method"] = c.Request.Method
		params["route"] = c.FullPath()
	}

	adjustments, skipped, err := model.AdjustUsersQuota(req.Ids, c.GetInt("role"), req.Mode, req.Value)
	if err != nil {
		respondUserQuotaAdjustmentError(c, req.Mode, req.Value, err, params)
		model.RecordOperationAuditLog(c.GetInt("id"), c.GetInt("role"), "Failed user quota adjustment", c.ClientIP(), action, params,
			auditOperatorInfo(c), &model.AuditRequestInfo{
				Method: c.Request.Method, Route: c.FullPath(), Status: c.Writer.Status(), Success: false,
			}, c)
		markAuditLogged(c)
		return
	}

	updatedIDs := make([]int, 0, len(adjustments))
	for _, adjustment := range adjustments {
		updatedIDs = append(updatedIDs, adjustment.UserID)
		recordUserQuotaAdjustmentAudit(c, action, adjustment, req.Mode, req.Value)
	}
	if len(adjustments) == 0 {
		params["skipped"] = skipped
		model.RecordOperationAuditLog(c.GetInt("id"), c.GetInt("role"), auditContentEN(action, params), c.ClientIP(), action, params,
			auditOperatorInfo(c), &model.AuditRequestInfo{
				Method: c.Request.Method, Route: c.FullPath(), Status: c.Writer.Status(), Success: true,
			}, c)
	}
	markAuditLogged(c)
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data": gin.H{
			"updated": len(adjustments),
			"skipped": skipped,
			"ids":     updatedIDs,
		},
	})
}
