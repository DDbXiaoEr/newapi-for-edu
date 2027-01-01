package model

import (
	"errors"
	"fmt"

	"github.com/QuantumNous/new-api/common"
	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

var (
	ErrInvalidUserQuotaAdjustment = errors.New("invalid user quota adjustment")
	ErrUserQuotaPermission        = errors.New("cannot adjust quota for this user role")
)

const MaxBatchAdjustUsersQuota = 200

// UserQuotaAdjustment is the immutable database snapshot of a committed manual
// adjustment. Pending relay deductions in the quota cache are not part of it.
type UserQuotaAdjustment struct {
	UserID   int
	Username string
	Before   int
	After    int
}

func validateUserQuotaAdjustment(mode string, value int) error {
	if mode != "add" && mode != "subtract" && mode != "override" {
		return ErrInvalidUserQuotaAdjustment
	}
	if mode != "override" && value <= 0 {
		return ErrInvalidUserQuotaAdjustment
	}
	if value > common.MaxWalletQuota || value < -common.MaxWalletQuota {
		return ErrWalletQuotaLimitExceeded
	}
	return nil
}

func calculateAdjustedUserQuota(current int, mode string, value int) (int, error) {
	if current > common.MaxWalletQuota || current < -common.MaxWalletQuota {
		return 0, ErrWalletQuotaLimitExceeded
	}
	quota := decimal.NewFromInt(int64(value))
	switch mode {
	case "add":
		quota = decimal.NewFromInt(int64(current)).Add(quota)
	case "subtract":
		quota = decimal.NewFromInt(int64(current)).Sub(quota)
	}
	after, err := common.WalletQuotaFromDecimalStrict(quota)
	if err != nil {
		return 0, ErrWalletQuotaLimitExceeded
	}
	return after, nil
}

func syncAdjustedUserQuotaCache(adjustment UserQuotaAdjustment) {
	// Apply only the committed difference, preserving outstanding reservations.
	// Both balances are bounded above, so their difference fits in int64.
	delta := int64(adjustment.After) - int64(adjustment.Before)
	if delta == 0 {
		return
	}
	if err := cacheIncrUserQuota(adjustment.UserID, delta); err != nil {
		common.SysError(fmt.Sprintf("failed to sync manual quota adjustment for user %d: %s", adjustment.UserID, err))
	}
}

func AdjustUserQuota(userID, operatorRole int, mode string, value int) (*UserQuotaAdjustment, error) {
	if userID <= 0 {
		return nil, ErrInvalidUserQuotaAdjustment
	}
	if err := validateUserQuotaAdjustment(mode, value); err != nil {
		return nil, err
	}

	var adjustment UserQuotaAdjustment
	err := DB.Transaction(func(tx *gorm.DB) error {
		var user User
		if err := lockForUpdate(tx).First(&user, userID).Error; err != nil {
			return err
		}
		if operatorRole != common.RoleRootUser && operatorRole <= user.Role {
			return ErrUserQuotaPermission
		}
		after, err := calculateAdjustedUserQuota(user.Quota, mode, value)
		if err != nil {
			return err
		}
		// An unchanged override is a successful operation, including on MySQL
		// configurations that count only changed rows in RowsAffected.
		if after != user.Quota {
			result := tx.Model(&User{}).Where("id = ?", userID).Update("quota", after)
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected != 1 {
				return gorm.ErrRecordNotFound
			}
		}
		adjustment = UserQuotaAdjustment{UserID: user.Id, Username: user.Username, Before: user.Quota, After: after}
		return nil
	})
	if err != nil {
		return nil, err
	}

	syncAdjustedUserQuotaCache(adjustment)
	return &adjustment, nil
}

// AdjustUsersQuota atomically applies the same adjustment to every eligible
// user. Users whose role the operator cannot manage are skipped, matching the
// single-user permission rule. If any eligible balance would leave the wallet
// bounds, the whole batch is rolled back.
func AdjustUsersQuota(ids []int, operatorRole int, mode string, value int) ([]UserQuotaAdjustment, int, error) {
	if len(ids) == 0 || len(ids) > MaxBatchAdjustUsersQuota {
		return nil, 0, ErrInvalidUserQuotaAdjustment
	}
	if err := validateUserQuotaAdjustment(mode, value); err != nil {
		return nil, 0, err
	}

	uniqueIDs := make([]int, 0, len(ids))
	seen := make(map[int]struct{}, len(ids))
	for _, id := range ids {
		if id <= 0 {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		uniqueIDs = append(uniqueIDs, id)
	}
	if len(uniqueIDs) == 0 {
		return nil, 0, nil
	}

	var adjustments []UserQuotaAdjustment
	skipped := 0
	err := DB.Transaction(func(tx *gorm.DB) error {
		var users []User
		if err := lockForUpdate(tx).Where("id IN ?", uniqueIDs).Order("id ASC").Find(&users).Error; err != nil {
			return err
		}
		skipped = len(uniqueIDs) - len(users)
		for _, user := range users {
			if operatorRole != common.RoleRootUser && operatorRole <= user.Role {
				skipped++
				continue
			}
			after, err := calculateAdjustedUserQuota(user.Quota, mode, value)
			if err != nil {
				return err
			}
			if after != user.Quota {
				result := tx.Model(&User{}).Where("id = ?", user.Id).Update("quota", after)
				if result.Error != nil {
					return result.Error
				}
				if result.RowsAffected != 1 {
					return gorm.ErrRecordNotFound
				}
			}
			adjustments = append(adjustments, UserQuotaAdjustment{
				UserID:   user.Id,
				Username: user.Username,
				Before:   user.Quota,
				After:    after,
			})
		}
		return nil
	})
	if err != nil {
		return nil, 0, err
	}

	for _, adjustment := range adjustments {
		syncAdjustedUserQuotaCache(adjustment)
	}
	return adjustments, skipped, nil
}
