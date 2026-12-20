package service

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/ratio_setting"

	"github.com/bytedance/gopkg/util/gopool"
)

const (
	groupMonthlyQuotaGrantTickInterval   = 1 * time.Minute
	groupMonthlyQuotaGrantRescanInterval = 1 * time.Hour
)

var groupMonthlyQuotaGrantOnce sync.Once

// StartGroupMonthlyQuotaGrantTask periodically grants the configured monthly
// quota to members of each group. It checks immediately on startup, then scans
// at most once per hour while repeating the same month, and starts a new scan
// promptly after the month changes. Each grant is tracked in the database so
// retries, restarts and multiple masters never credit the same account twice in
// the same calendar month.
func StartGroupMonthlyQuotaGrantTask() {
	groupMonthlyQuotaGrantOnce.Do(func() {
		if !common.IsMasterNode {
			return
		}
		gopool.Go(func() {
			logger.LogInfo(context.Background(), fmt.Sprintf("group monthly quota grant task started: tick=%s", groupMonthlyQuotaGrantTickInterval))
			ticker := time.NewTicker(groupMonthlyQuotaGrantTickInterval)
			defer ticker.Stop()

			var lastScanMonth string
			var lastScanAt time.Time
			run := func(now time.Time) {
				month := now.Format("2006-01")
				if month == lastScanMonth && now.Sub(lastScanAt) < groupMonthlyQuotaGrantRescanInterval {
					return
				}
				summary, err := RunGroupMonthlyQuotaGrantOnce(now)
				if err != nil {
					logger.LogWarn(context.Background(), fmt.Sprintf("group monthly quota grant task failed: %v", err))
					return
				}
				if summary.Groups == 0 {
					return
				}
				lastScanMonth = month
				lastScanAt = now
				if summary.GrantedUsers > 0 || summary.FailedUsers > 0 {
					logger.LogInfo(context.Background(), fmt.Sprintf(
						"group monthly quota grant: month=%s groups=%d granted=%d skipped=%d failed=%d total_quota=%d",
						summary.Month, summary.Groups, summary.GrantedUsers, summary.SkippedUsers, summary.FailedUsers, summary.TotalQuota,
					))
				}
			}

			run(time.Now())
			for now := range ticker.C {
				run(now)
			}
		})
	})
}

// RunGroupMonthlyQuotaGrantOnce performs one grant pass for the calendar month
// containing now using the current group monthly quota settings.
func RunGroupMonthlyQuotaGrantOnce(now time.Time) (*model.GroupMonthlyQuotaGrantSummary, error) {
	month := now.Format("2006-01")
	activeGroups := make(map[string]int)
	for rawGroup, quota := range ratio_setting.GetGroupMonthlyQuotaCopy() {
		groupName := strings.TrimSpace(rawGroup)
		if groupName == "" || quota <= 0 {
			continue
		}
		activeGroups[groupName] = quota
	}
	if len(activeGroups) == 0 {
		return &model.GroupMonthlyQuotaGrantSummary{Month: month}, nil
	}
	return model.GrantGroupMonthlyQuota(month, activeGroups)
}
