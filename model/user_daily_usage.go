package model

import (
	"errors"
	"time"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const userDailyUsageDateLayout = "2006-01-02"

// UserDailyUsage tracks quota consumed by a user on a local calendar day. It is
// used to enforce the Shibboleth trial account's administrator-configured daily
// limit independently of the wallet balance and token quota.
type UserDailyUsage struct {
	UserId    int    `json:"user_id" gorm:"primaryKey"`
	Date      string `json:"date" gorm:"primaryKey;type:varchar(10)"`
	UsedQuota int    `json:"used_quota"`
	UpdatedAt int64  `json:"updated_at"`
}

func (UserDailyUsage) TableName() string {
	return "user_daily_usage"
}

func userDailyUsageDate(at time.Time) string {
	return at.Format(userDailyUsageDateLayout)
}

// AddUserDailyUsage adds a consumption delta to the user's current-day bucket.
// Negative deltas (refunds) are clamped at zero so a refund can never create a
// negative usage total that would bypass the next limit check.
func AddUserDailyUsage(userId int, delta int, at time.Time) error {
	if userId <= 0 || delta == 0 {
		return nil
	}
	date := userDailyUsageDate(at)
	now := common.GetTimestamp()
	return DB.Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "user_id"}, {Name: "date"}},
		DoUpdates: clause.Assignments(map[string]any{
			"used_quota": gorm.Expr("GREATEST(user_daily_usage.used_quota + ?, 0)", delta),
			"updated_at": now,
		}),
	}).Create(&UserDailyUsage{
		UserId:    userId,
		Date:      date,
		UsedQuota: max(delta, 0),
		UpdatedAt: now,
	}).Error
}

// GetUserDailyUsedQuota returns the quota this user consumed on the local day
// containing at. A missing row means zero usage.
func GetUserDailyUsedQuota(userId int, at time.Time) (int, error) {
	if userId <= 0 {
		return 0, errors.New("id is empty")
	}
	var usage UserDailyUsage
	err := DB.Where("user_id = ? AND date = ?", userId, userDailyUsageDate(at)).First(&usage).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return usage.UsedQuota, nil
}
