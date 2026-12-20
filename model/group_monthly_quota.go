package model

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"

	"gorm.io/gorm"
)

// GroupMonthlyQuotaGrant records that a user has received the monthly group
// balance grant for a calendar month. The (user_id, grant_month) unique index
// guarantees each account receives at most one grant per month.
type GroupMonthlyQuotaGrant struct {
	Id         int    `json:"id" gorm:"primaryKey;autoIncrement"`
	UserId     int    `json:"user_id" gorm:"not null;uniqueIndex:idx_group_monthly_grant_user_month"`
	GrantMonth string `json:"grant_month" gorm:"type:varchar(7);not null;uniqueIndex:idx_group_monthly_grant_user_month"`
	GroupName  string `json:"group_name" gorm:"type:varchar(64);not null"`
	Quota      int    `json:"quota" gorm:"not null"`
	CreatedAt  int64  `json:"created_at" gorm:"bigint"`
}

func (GroupMonthlyQuotaGrant) TableName() string {
	return "group_monthly_quota_grants"
}

type GroupMonthlyQuotaGrantSummary struct {
	Month        string `json:"month"`
	Groups       int    `json:"groups"`
	GrantedUsers int    `json:"granted_users"`
	SkippedUsers int    `json:"skipped_users"`
	FailedUsers  int    `json:"failed_users"`
	TotalQuota   int64  `json:"total_quota"`
}

// GrantGroupMonthlyQuota credits the configured monthly quota to every enabled
// member of each group exactly once per calendar month. Users that already have
// a grant record for the month (including users who changed groups) are skipped.
func GrantGroupMonthlyQuota(month string, groupQuotas map[string]int) (*GroupMonthlyQuotaGrantSummary, error) {
	parsedMonth, err := time.Parse("2006-01", month)
	if err != nil || parsedMonth.Format("2006-01") != month {
		return nil, fmt.Errorf("invalid grant month: %s", month)
	}

	activeGroups := make(map[string]int)
	for rawGroup, quota := range groupQuotas {
		groupName := strings.TrimSpace(rawGroup)
		if groupName == "" || quota <= 0 {
			continue
		}
		if quota > common.MaxWalletQuota {
			return nil, fmt.Errorf("group %s monthly quota exceeds maximum wallet quota", groupName)
		}
		activeGroups[groupName] = quota
	}

	summary := &GroupMonthlyQuotaGrantSummary{
		Month:  month,
		Groups: len(activeGroups),
	}
	if len(activeGroups) == 0 {
		return summary, nil
	}

	groupNames := make([]string, 0, len(activeGroups))
	for groupName := range activeGroups {
		groupNames = append(groupNames, groupName)
	}
	sort.Strings(groupNames)

	for _, groupName := range groupNames {
		quota := activeGroups[groupName]
		var users []User
		err := DB.Model(&User{}).
			Select("id", "username", commonGroupCol).
			Where(commonGroupCol+" = ? AND status = ?", groupName, common.UserStatusEnabled).
			Where("id NOT IN (?)", DB.Model(&GroupMonthlyQuotaGrant{}).
				Select("user_id").
				Where("grant_month = ?", month)).
			Order("id ASC").
			Find(&users).Error
		if err != nil {
			return summary, fmt.Errorf("list users for group %s: %w", groupName, err)
		}

		for _, user := range users {
			granted, err := grantGroupMonthlyQuotaToUser(user.Id, groupName, month, quota)
			if err != nil {
				summary.FailedUsers++
				common.SysError(fmt.Sprintf("failed to grant group monthly quota to user %d (group %s, month %s): %v", user.Id, groupName, month, err))
				continue
			}
			if !granted {
				summary.SkippedUsers++
				continue
			}
			summary.GrantedUsers++
			summary.TotalQuota += int64(quota)
			syncCreditUserQuotaCache(user.Id, quota, "group monthly quota grant")
			RecordLog(user.Id, LogTypeSystem, fmt.Sprintf("每月分组额度赠送（%s 分组）：%s", groupName, logger.LogQuota(quota)))
		}
	}

	return summary, nil
}

func grantGroupMonthlyQuotaToUser(userId int, groupName, month string, quota int) (bool, error) {
	if userId <= 0 || groupName == "" || quota <= 0 {
		return false, fmt.Errorf("invalid monthly quota grant parameters")
	}
	granted := false
	err := DB.Transaction(func(tx *gorm.DB) error {
		var user User
		if err := lockForUpdate(tx).
			Select("id", "username", "status", commonGroupCol).
			First(&user, userId).Error; err != nil {
			return err
		}
		if user.Status != common.UserStatusEnabled || user.Group != groupName {
			return nil
		}

		var existing int64
		if err := tx.Model(&GroupMonthlyQuotaGrant{}).
			Where("user_id = ? AND grant_month = ?", userId, month).
			Count(&existing).Error; err != nil {
			return err
		}
		if existing > 0 {
			return nil
		}

		grant := GroupMonthlyQuotaGrant{
			UserId:     userId,
			GrantMonth: month,
			GroupName:  groupName,
			Quota:      quota,
			CreatedAt:  common.GetTimestamp(),
		}
		if err := tx.Create(&grant).Error; err != nil {
			return err
		}

		result := tx.Model(&User{}).
			Where("id = ? AND quota <= ?", userId, common.MaxWalletQuota-quota).
			Update("quota", gorm.Expr("quota + ?", quota))
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return ErrWalletQuotaLimitExceeded
		}
		granted = true
		return nil
	})
	if err != nil {
		return false, err
	}
	return granted, nil
}
