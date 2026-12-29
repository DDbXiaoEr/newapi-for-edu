package model

import (
	"errors"
	"time"

	"gorm.io/gorm"
)

// ErrTokenDailyQuotaExceeded is returned when a request would push a token past
// its configured daily quota limit. It is distinct from an exhausted total
// quota so callers can surface a clearer error message.
var ErrTokenDailyQuotaExceeded = errors.New("token daily quota exceeded")

// TokenDailyQuotaDayStart returns the Unix timestamp of 00:00 local time for
// the day containing now.
func TokenDailyQuotaDayStart(now time.Time) int64 {
	year, month, day := now.Date()
	return time.Date(year, month, day, 0, 0, 0, 0, now.Location()).Unix()
}

// currentTokenDailyQuotaDayStart returns the start of the current local day.
func currentTokenDailyQuotaDayStart() int64 {
	return TokenDailyQuotaDayStart(time.Now())
}

// GetDailyQuotaRemaining returns how much this token may still consume today.
// A limited total quota caps the daily budget, so when the remaining total is
// smaller than the configured daily limit the remaining total becomes today's
// available quota.
func (token *Token) GetDailyQuotaRemaining() int {
	if token.DailyQuotaLimit <= 0 {
		return 0
	}
	remaining := token.DailyQuotaLimit - token.DailyUsedQuota
	if !token.UnlimitedQuota && remaining > token.RemainQuota {
		remaining = token.RemainQuota
	}
	if remaining < 0 {
		remaining = 0
	}
	return remaining
}

// GetQuotaQueryRemaining returns the remaining quota reported by token quota
// queries. When a daily limit is configured it returns today's remaining quota
// (already capped by the remaining total for limited tokens); otherwise it
// falls back to the token's remaining total quota.
func (token *Token) GetQuotaQueryRemaining() int {
	if token.DailyQuotaLimit > 0 {
		return token.GetDailyQuotaRemaining()
	}
	return token.RemainQuota
}

// normalizeDailyQuota rolls an in-memory token snapshot onto the current local
// day without touching storage. Readers use it so a cached token cannot expose
// yesterday's usage after midnight.
func (token *Token) normalizeDailyQuota(dayStart int64) {
	if token.DailyQuotaResetTime < dayStart {
		token.DailyUsedQuota = 0
		token.DailyQuotaResetTime = dayStart
	}
}

// ResetStaleTokenDailyQuota clears the daily usage of every token whose daily
// bucket belongs to a previous day. Tokens that were never used keep a zero
// reset timestamp and are skipped, so the maintenance query only touches rows
// that were active on a previous day.
//
// The update is intentionally idempotent: the stale-bucket predicate makes the
// first concurrent run reset the rows and every later run update zero rows.
// Callers do not need an application-level lock for correctness.
func ResetStaleTokenDailyQuota() (int64, error) {
	dayStart := currentTokenDailyQuotaDayStart()
	result := DB.Model(&Token{}).
		Where("daily_quota_reset_time > 0 AND daily_quota_reset_time < ?", dayStart).
		Updates(map[string]any{
			"daily_used_quota":       0,
			"daily_quota_reset_time": dayStart,
		})
	return result.RowsAffected, result.Error
}

// tokenDailyQuotaWouldExceed reports whether the token's current daily bucket
// plus quota would exceed its configured daily limit. It is used only on the
// database fallback path after a conditional update was rejected.
func tokenDailyQuotaWouldExceed(id int, quota int, unlimited bool) (bool, error) {
	var token Token
	err := DB.Select("daily_quota_limit", "daily_used_quota", "daily_quota_reset_time", "remain_quota").
		First(&token, id).Error
	if err != nil {
		return false, err
	}
	if token.DailyQuotaLimit <= 0 {
		return false, nil
	}
	used := token.DailyUsedQuota
	if token.DailyQuotaResetTime < currentTokenDailyQuotaDayStart() {
		used = 0
	}
	effectiveLimit := token.DailyQuotaLimit
	if !unlimited {
		available := token.RemainQuota + used
		if available < effectiveLimit {
			effectiveLimit = available
		}
	}
	return used+quota > effectiveLimit, nil
}

// tokenDailyQuotaDBUpdates builds the column expressions shared by the
// synchronous token consumption paths. dailyDelta is added to the bucket's used
// quota after rolling the bucket over when it belongs to a previous day.
func tokenDailyQuotaDBUpdates(dayStart int64, dailyDelta int) map[string]any {
	return map[string]any{
		"daily_used_quota": gorm.Expr(
			"GREATEST(CASE WHEN daily_quota_reset_time < ? THEN 0 ELSE daily_used_quota END + ?, 0)",
			dayStart, dailyDelta),
		"daily_quota_reset_time": gorm.Expr(
			"CASE WHEN daily_quota_reset_time < ? THEN ? ELSE daily_quota_reset_time END",
			dayStart, dayStart),
	}
}

// tokenDailyQuotaCondition accepts rows whose current daily bucket has room for
// quota more units. A limit of zero disables the check.
func tokenDailyQuotaCondition() string {
	return "daily_quota_limit <= 0 OR (CASE WHEN daily_quota_reset_time < ? THEN 0 ELSE daily_used_quota END) + ? <= daily_quota_limit"
}
