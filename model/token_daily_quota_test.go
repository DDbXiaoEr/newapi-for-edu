package model

import (
	"context"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestReserveTokenDailyQuotaWithoutRedis(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)

	token := createReserveTestToken(t, 100)
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", token.Id).Update("daily_quota_limit", 10).Error)

	reserved, err := TryReserveTokenQuota(token.Id, token.Key, 6, false)
	require.NoError(t, err)
	require.True(t, reserved)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 5, false)
	assert.ErrorIs(t, err, ErrTokenDailyQuotaExceeded)
	assert.False(t, reserved)

	reloaded := getTokenFromDB(t, token.Id)
	assert.Equal(t, 94, reloaded.RemainQuota)
	assert.Equal(t, 6, reloaded.UsedQuota)
	assert.Equal(t, 6, reloaded.DailyUsedQuota)

	// A stale bucket is rolled over lazily before the new charge is checked.
	yesterday := currentTokenDailyQuotaDayStart() - 86400
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", token.Id).Updates(map[string]any{
		"daily_used_quota":       6,
		"daily_quota_reset_time": yesterday,
	}).Error)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 6, false)
	require.NoError(t, err)
	assert.True(t, reserved)
	reloaded = getTokenFromDB(t, token.Id)
	assert.Equal(t, 6, reloaded.DailyUsedQuota)
	assert.Equal(t, currentTokenDailyQuotaDayStart(), reloaded.DailyQuotaResetTime)
}

func TestReserveUnlimitedTokenStillHonorsDailyQuota(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)

	token := createReserveTestToken(t, 0)
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", token.Id).Updates(map[string]any{
		"unlimited_quota":        true,
		"daily_quota_limit":      10,
		"daily_used_quota":       8,
		"daily_quota_reset_time": currentTokenDailyQuotaDayStart(),
	}).Error)

	reserved, err := TryReserveTokenQuota(token.Id, token.Key, 3, true)
	assert.ErrorIs(t, err, ErrTokenDailyQuotaExceeded)
	assert.False(t, reserved)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 2, true)
	require.NoError(t, err)
	assert.True(t, reserved)
	reloaded := getTokenFromDB(t, token.Id)
	assert.Equal(t, 10, reloaded.DailyUsedQuota)
	assert.Equal(t, -2, reloaded.RemainQuota, "unlimited tokens may overdraw the total balance")
}

func TestDailyQuotaCappedByRemainingTotalWithoutRedis(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)

	token := createReserveTestToken(t, 30)
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", token.Id).Update("daily_quota_limit", 100).Error)

	reserved, err := TryReserveTokenQuota(token.Id, token.Key, 40, false)
	assert.ErrorIs(t, err, ErrTokenDailyQuotaExceeded)
	assert.False(t, reserved)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 20, false)
	require.NoError(t, err)
	require.True(t, reserved)

	reloaded := getTokenFromDB(t, token.Id)
	assert.Equal(t, 10, reloaded.RemainQuota)
	assert.Equal(t, 20, reloaded.DailyUsedQuota)
	assert.Equal(t, 10, reloaded.GetDailyQuotaRemaining())
}

func TestDailyQuotaCappedByRemainingTotalWithRedis(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)

	token := createReserveTestToken(t, 30)
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", token.Id).Update("daily_quota_limit", 100).Error)
	_, err := GetTokenByKey(token.Key, true)
	require.NoError(t, err)

	reserved, err := TryReserveTokenQuota(token.Id, token.Key, 40, false)
	assert.ErrorIs(t, err, ErrTokenDailyQuotaExceeded)
	assert.False(t, reserved)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 20, false)
	require.NoError(t, err)
	require.True(t, reserved)

	cached, err := cacheGetTokenByKey(token.Key)
	require.NoError(t, err)
	assert.Equal(t, 10, cached.RemainQuota)
	assert.Equal(t, 20, cached.DailyUsedQuota)
	assert.Equal(t, 10, cached.GetDailyQuotaRemaining())
}

func TestGetDailyQuotaRemainingIgnoresTotalCapForUnlimitedToken(t *testing.T) {
	token := Token{
		UnlimitedQuota:  true,
		DailyQuotaLimit: 100,
		DailyUsedQuota:  20,
	}
	assert.Equal(t, 80, token.GetDailyQuotaRemaining())
}

func TestGetQuotaQueryRemainingUsesDailyRemainingWhenLimited(t *testing.T) {
	token := Token{
		UnlimitedQuota:  true,
		DailyQuotaLimit: 100,
		DailyUsedQuota:  20,
		RemainQuota:     500,
	}
	assert.Equal(t, 80, token.GetQuotaQueryRemaining())

	token.DailyQuotaLimit = 0
	assert.Equal(t, 500, token.GetQuotaQueryRemaining())

	token.UnlimitedQuota = false
	token.DailyQuotaLimit = 100
	token.RemainQuota = 30
	assert.Equal(t, 30, token.GetQuotaQueryRemaining())

	token.DailyUsedQuota = 100
	assert.Equal(t, 0, token.GetQuotaQueryRemaining())
}

func TestReserveTokenDailyQuotaWithRedis(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)
	useUserCacheMiniRedis(t)

	token := createReserveTestToken(t, 100)
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", token.Id).Update("daily_quota_limit", 10).Error)
	_, err := GetTokenByKey(token.Key, true)
	require.NoError(t, err)

	reserved, err := TryReserveTokenQuota(token.Id, token.Key, 6, false)
	require.NoError(t, err)
	require.True(t, reserved)

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 5, false)
	assert.ErrorIs(t, err, ErrTokenDailyQuotaExceeded)
	assert.False(t, reserved)

	// The cached daily bucket also rolls over lazily at the day boundary.
	yesterday := currentTokenDailyQuotaDayStart() - 86400
	require.NoError(t, common.RDB.HSet(context.Background(), getTokenCacheKey(token.Key), map[string]any{
		"DailyUsedQuota":      10,
		"DailyQuotaResetTime": yesterday,
	}).Err())

	reserved, err = TryReserveTokenQuota(token.Id, token.Key, 7, false)
	require.NoError(t, err)
	assert.True(t, reserved)

	cached, err := cacheGetTokenByKey(token.Key)
	require.NoError(t, err)
	assert.Equal(t, 7, cached.DailyUsedQuota)
	assert.Equal(t, currentTokenDailyQuotaDayStart(), cached.DailyQuotaResetTime)
}

func TestResetStaleTokenDailyQuota(t *testing.T) {
	truncateTables(t)
	resetBatchUpdateTestState(t)

	stale := createReserveTestToken(t, 100)
	unused := createReserveTestToken(t, 100)
	yesterday := currentTokenDailyQuotaDayStart() - 86400
	require.NoError(t, DB.Model(&Token{}).Where("id = ?", stale.Id).Updates(map[string]any{
		"daily_used_quota":       37,
		"daily_quota_reset_time": yesterday,
	}).Error)

	reset, err := ResetStaleTokenDailyQuota()
	require.NoError(t, err)
	assert.EqualValues(t, 1, reset)

	reloaded := getTokenFromDB(t, stale.Id)
	assert.Zero(t, reloaded.DailyUsedQuota)
	assert.Equal(t, currentTokenDailyQuotaDayStart(), reloaded.DailyQuotaResetTime)
	assert.Zero(t, getTokenFromDB(t, unused.Id).DailyQuotaResetTime)
}
