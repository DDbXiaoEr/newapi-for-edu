package service

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"

	"github.com/bytedance/gopkg/util/gopool"
)

const tokenDailyQuotaResetTickInterval = time.Minute

var (
	tokenDailyQuotaResetOnce    sync.Once
	tokenDailyQuotaResetRunning atomic.Bool
)

// StartTokenDailyQuotaResetTask clears previous-day usage for every token once
// per minute. Enforcement itself rolls the daily bucket lazily in the Redis and
// database reservation paths, so this task mainly keeps the persisted usage
// visible in the dashboard aligned with the 00:00 boundary.
//
// Only master nodes start the loop. Even when several master nodes share one
// database, the reset is safe to run concurrently: ResetStaleTokenDailyQuota
// only updates rows whose bucket is still stale, so the first committed update
// wins and the others update zero rows. No distributed lock is required for
// correctness; set NODE_TYPE=slave on nodes that should not run maintenance
// tasks to avoid duplicate work.
func StartTokenDailyQuotaResetTask() {
	tokenDailyQuotaResetOnce.Do(func() {
		if !common.IsMasterNode {
			return
		}
		gopool.Go(func() {
			logger.LogInfo(context.Background(), fmt.Sprintf("token daily quota reset task started: tick=%s", tokenDailyQuotaResetTickInterval))
			ticker := time.NewTicker(tokenDailyQuotaResetTickInterval)
			defer ticker.Stop()

			runTokenDailyQuotaResetOnce()
			for range ticker.C {
				runTokenDailyQuotaResetOnce()
			}
		})
	})
}

func runTokenDailyQuotaResetOnce() {
	if !tokenDailyQuotaResetRunning.CompareAndSwap(false, true) {
		return
	}
	defer tokenDailyQuotaResetRunning.Store(false)

	reset, err := model.ResetStaleTokenDailyQuota()
	if err != nil {
		logger.LogWarn(context.Background(), fmt.Sprintf("token daily quota reset task failed: %v", err))
		return
	}
	if common.DebugEnabled && reset > 0 {
		logger.LogDebug(context.Background(), "token daily quota reset: count=%d", reset)
	}
}
