package model

import (
	"context"
	"errors"
	"fmt"
	"strconv"

	"github.com/QuantumNous/new-api/common"
	"gorm.io/gorm"
)

type cacheQuotaResult int

const (
	cacheQuotaInsufficient cacheQuotaResult = iota
	cacheQuotaOK
	cacheQuotaMiss
	cacheQuotaDailyExceeded
)

const userQuotaReserveScript = `
if tonumber(redis.call('HGET', KEYS[1], 'Id') or '0') ~= tonumber(ARGV[2])
  or tonumber(redis.call('HGET', KEYS[1], 'CacheSchema') or '0') ~= tonumber(ARGV[3])
  or redis.call('HEXISTS', KEYS[1], 'Quota') == 0 then
  return -1
end
local quota = tonumber(redis.call('HGET', KEYS[1], 'Quota'))
if quota == nil or quota < tonumber(ARGV[1]) then
  return 0
end
redis.call('HINCRBY', KEYS[1], 'Quota', -tonumber(ARGV[1]))
return 1`

const userQuotaDeltaScript = `
if tonumber(redis.call('HGET', KEYS[1], 'Id') or '0') ~= tonumber(ARGV[2])
  or tonumber(redis.call('HGET', KEYS[1], 'CacheSchema') or '0') ~= tonumber(ARGV[3])
  or redis.call('HEXISTS', KEYS[1], 'Quota') == 0 then
  return -1
end
redis.call('HINCRBY', KEYS[1], 'Quota', ARGV[1])
return 1`

const tokenQuotaReserveScript = `
if tonumber(redis.call('HGET', KEYS[1], 'Id') or '0') ~= tonumber(ARGV[2])
  or redis.call('HEXISTS', KEYS[1], 'RemainQuota') == 0
  or redis.call('HEXISTS', KEYS[1], 'UsedQuota') == 0 then
  return -1
end
local amount = tonumber(ARGV[1])
local todayStart = tonumber(ARGV[4])
local resetAt = tonumber(redis.call('HGET', KEYS[1], 'DailyQuotaResetTime') or '0')
if resetAt == nil or resetAt < todayStart then
  redis.call('HSET', KEYS[1], 'DailyQuotaResetTime', todayStart, 'DailyUsedQuota', 0)
end
local dailyLimit = tonumber(redis.call('HGET', KEYS[1], 'DailyQuotaLimit') or '0') or 0
local dailyUsed = tonumber(redis.call('HGET', KEYS[1], 'DailyUsedQuota') or '0') or 0
local remain = nil
if ARGV[5] ~= 'true' then
  remain = tonumber(redis.call('HGET', KEYS[1], 'RemainQuota'))
  -- The daily budget can never exceed what is left in the total quota. When
  -- the remaining balance is lower, today's quota is effectively that balance.
  if remain ~= nil and dailyLimit > 0 and remain + dailyUsed < dailyLimit then
    dailyLimit = remain + dailyUsed
  end
end
if dailyLimit > 0 and dailyUsed + amount > dailyLimit then
  return -2
end
if ARGV[5] ~= 'true' then
  if remain == nil or remain < amount then
    return 0
  end
end
redis.call('HINCRBY', KEYS[1], 'RemainQuota', -amount)
redis.call('HINCRBY', KEYS[1], 'UsedQuota', amount)
redis.call('HINCRBY', KEYS[1], 'DailyUsedQuota', amount)
redis.call('HSET', KEYS[1], 'AccessedTime', ARGV[3])
return 1`

const tokenQuotaDeltaScript = `
if tonumber(redis.call('HGET', KEYS[1], 'Id') or '0') ~= tonumber(ARGV[2])
  or redis.call('HEXISTS', KEYS[1], 'RemainQuota') == 0
  or redis.call('HEXISTS', KEYS[1], 'UsedQuota') == 0 then
  return -1
end
local delta = tonumber(ARGV[1])
local todayStart = tonumber(ARGV[4])
local resetAt = tonumber(redis.call('HGET', KEYS[1], 'DailyQuotaResetTime') or '0')
if resetAt == nil or resetAt < todayStart then
  redis.call('HSET', KEYS[1], 'DailyQuotaResetTime', todayStart, 'DailyUsedQuota', 0)
end
redis.call('HINCRBY', KEYS[1], 'RemainQuota', delta)
redis.call('HINCRBY', KEYS[1], 'UsedQuota', -delta)
local dailyUsed = tonumber(redis.call('HINCRBY', KEYS[1], 'DailyUsedQuota', -delta))
if dailyUsed ~= nil and dailyUsed < 0 then
  redis.call('HSET', KEYS[1], 'DailyUsedQuota', 0)
end
redis.call('HSET', KEYS[1], 'AccessedTime', ARGV[3])
return 1`

func quotaResultFromLua(result int, err error) (cacheQuotaResult, error) {
	if err != nil {
		return cacheQuotaMiss, err
	}
	switch result {
	case 1:
		return cacheQuotaOK, nil
	case 0:
		return cacheQuotaInsufficient, nil
	case -2:
		return cacheQuotaDailyExceeded, nil
	default:
		return cacheQuotaMiss, nil
	}
}

func cacheTryReserveUserQuota(userID int, amount int64) (cacheQuotaResult, error) {
	result, err := common.RDB.Eval(context.Background(), userQuotaReserveScript,
		[]string{getUserCacheKey(userID)}, amount, userID, userCacheSchemaVersion).Int()
	return quotaResultFromLua(result, err)
}

func cacheApplyUserQuotaDelta(userID int, delta int64) (cacheQuotaResult, error) {
	result, err := common.RDB.Eval(context.Background(), userQuotaDeltaScript,
		[]string{getUserCacheKey(userID)}, delta, userID, userCacheSchemaVersion).Int()
	return quotaResultFromLua(result, err)
}

func cacheTryReserveTokenQuota(id int, key string, amount int64, unlimited bool) (cacheQuotaResult, error) {
	result, err := common.RDB.Eval(context.Background(), tokenQuotaReserveScript,
		[]string{getTokenCacheKey(key)}, amount, id, common.GetTimestamp(),
		currentTokenDailyQuotaDayStart(), strconv.FormatBool(unlimited)).Int()
	return quotaResultFromLua(result, err)
}

func cacheApplyTokenQuotaDelta(id int, key string, delta int64) (cacheQuotaResult, error) {
	result, err := common.RDB.Eval(context.Background(), tokenQuotaDeltaScript,
		[]string{getTokenCacheKey(key)}, delta, id, common.GetTimestamp(),
		currentTokenDailyQuotaDayStart()).Int()
	return quotaResultFromLua(result, err)
}

// persistUserQuotaDelta 把已在缓存侧预扣成功的增量落库；批量模式下入队，
// 直写模式下要求行存在（用户已删除时报错，交由调用方补偿缓存）。
func persistUserQuotaDelta(id int, delta int) error {
	if common.BatchUpdateEnabled {
		addNewRecord(BatchUpdateTypeUserQuota, id, delta)
		return nil
	}
	result := DB.Model(&User{}).Where("id = ?", id).Update("quota", gorm.Expr("quota + ?", delta))
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func persistTokenQuotaDelta(id int, delta int) error {
	if common.BatchUpdateEnabled {
		addNewRecord(BatchUpdateTypeTokenQuota, id, delta)
		return nil
	}
	updates := tokenDailyQuotaDBUpdates(currentTokenDailyQuotaDayStart(), -delta)
	updates["remain_quota"] = gorm.Expr("remain_quota + ?", delta)
	updates["used_quota"] = gorm.Expr("used_quota - ?", delta)
	updates["accessed_time"] = common.GetTimestamp()
	result := DB.Model(&Token{}).Where("id = ?", id).Updates(updates)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func reserveUserQuotaDB(id int, quota int) (bool, error) {
	result := DB.Model(&User{}).
		Where("id = ? AND quota >= ?", id, quota).
		Update("quota", gorm.Expr("quota - ?", quota))
	return result.RowsAffected == 1, result.Error
}

func reserveTokenQuotaDB(id int, quota int, unlimited bool) (bool, error) {
	dayStart := currentTokenDailyQuotaDayStart()
	query := DB.Model(&Token{}).
		Where("id = ?", id).
		Where(tokenDailyQuotaCondition(), dayStart, quota)
	if !unlimited {
		query = query.Where("remain_quota >= ?", quota)
	}
	updates := tokenDailyQuotaDBUpdates(dayStart, quota)
	updates["remain_quota"] = gorm.Expr("remain_quota - ?", quota)
	updates["used_quota"] = gorm.Expr("used_quota + ?", quota)
	updates["accessed_time"] = common.GetTimestamp()
	result := query.Updates(updates)
	if result.Error != nil {
		return false, result.Error
	}
	if result.RowsAffected == 1 {
		return true, nil
	}
	exceeded, err := tokenDailyQuotaWouldExceed(id, quota, unlimited)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return false, nil
		}
		return false, err
	}
	if exceeded {
		return false, ErrTokenDailyQuotaExceeded
	}
	return false, nil
}

// TryReserveUserQuota atomically checks and deducts a user's wallet quota.
// 缓存命中时以缓存余额为准（避免批量模式下过期的数据库余额放大并发超扣）；
// Redis 异常或水合失败时降级为数据库条件更新，保证服务可用。
func TryReserveUserQuota(id int, quota int) (bool, error) {
	if quota < 0 {
		return false, errors.New("quota 不能为负数！")
	}
	if quota == 0 {
		return true, nil
	}
	if !common.RedisEnabled {
		return reserveUserQuotaDB(id, quota)
	}

	result, err := cacheTryReserveUserQuota(id, int64(quota))
	if err == nil && result == cacheQuotaMiss {
		if _, hydrateErr := GetUserCache(id); hydrateErr == nil {
			result, err = cacheTryReserveUserQuota(id, int64(quota))
		}
	}
	if err != nil || result == cacheQuotaMiss {
		if err != nil {
			common.SysLog("user quota cache reserve unavailable, falling back to database: " + err.Error())
		}
		return reserveUserQuotaDB(id, quota)
	}
	if result == cacheQuotaInsufficient {
		return false, nil
	}
	if err = persistUserQuotaDelta(id, -quota); err != nil {
		compensated, compensateErr := cacheApplyUserQuotaDelta(id, int64(quota))
		if compensateErr != nil || compensated != cacheQuotaOK {
			common.SysError(fmt.Sprintf("failed to compensate reserved user quota: result=%d error=%v", compensated, compensateErr))
		}
		return false, err
	}
	return true, nil
}

// TryReserveTokenQuota atomically checks and deducts a token quota. Unlimited
// tokens skip the balance check but still update remain/used accounting.
func TryReserveTokenQuota(id int, key string, quota int, unlimited bool) (bool, error) {
	if quota < 0 {
		return false, errors.New("quota 不能为负数！")
	}
	if quota == 0 {
		return true, nil
	}
	if !common.RedisEnabled {
		return reserveTokenQuotaDB(id, quota, unlimited)
	}

	result, err := cacheTryReserveTokenQuota(id, key, int64(quota), unlimited)
	if err == nil && result == cacheQuotaMiss {
		if _, hydrateErr := GetTokenByKey(key, true); hydrateErr == nil {
			result, err = cacheTryReserveTokenQuota(id, key, int64(quota), unlimited)
		}
	}
	if err != nil || result == cacheQuotaMiss {
		if err != nil {
			common.SysLog("token quota cache reserve unavailable, falling back to database: " + err.Error())
		}
		return reserveTokenQuotaDB(id, quota, unlimited)
	}
	if result == cacheQuotaInsufficient {
		return false, nil
	}
	if result == cacheQuotaDailyExceeded {
		return false, ErrTokenDailyQuotaExceeded
	}
	if err = persistTokenQuotaDelta(id, -quota); err != nil {
		compensated, compensateErr := cacheApplyTokenQuotaDelta(id, key, int64(quota))
		if compensateErr != nil || compensated != cacheQuotaOK {
			common.SysError(fmt.Sprintf("failed to compensate reserved token quota: result=%d error=%v", compensated, compensateErr))
		}
		return false, err
	}
	return true, nil
}
