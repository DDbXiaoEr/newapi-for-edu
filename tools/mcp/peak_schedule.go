package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/billingexpr"
	"github.com/QuantumNous/new-api/setting/billing_setting"
)

type peakScheduleUpdate struct {
	Reset             bool                         `json:"reset,omitempty"`
	Enabled           *bool                        `json:"enabled,omitempty"`
	Timezone          *string                      `json:"timezone,omitempty"`
	Periods           *[]billingexpr.PeakPeriod    `json:"periods,omitempty"`
	OffPeakDateRanges *[]billingexpr.PeakDateRange `json:"off_peak_date_ranges,omitempty"`
}

func (u peakScheduleUpdate) hasFields() bool {
	return u.Enabled != nil || u.Timezone != nil || u.Periods != nil || u.OffPeakDateRanges != nil
}

func peakDateRangeSchema(description string) map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"start": map[string]any{
				"type":        "string",
				"description": "起始本地日期（YYYY-MM-DD）",
			},
			"end": map[string]any{
				"type":        "string",
				"description": "结束本地日期（YYYY-MM-DD，含当日）；省略或留空表示仅 start 当天",
			},
		},
		"required":             []string{"start"},
		"additionalProperties": false,
		"description":          description,
	}
}

func peakScheduleUpdateSchema() map[string]any {
	periodSchema := map[string]any{
		"type": "object",
		"properties": map[string]any{
			"days": map[string]any{
				"type":        "array",
				"items":       map[string]any{"type": "integer", "minimum": 0, "maximum": 6},
				"description": "生效星期，0=周日、1=周一 … 6=周六（Go weekday 编号）",
			},
			"date_ranges": map[string]any{
				"type":        "array",
				"items":       peakDateRangeSchema("指定日期范围作为峰时时段"),
				"description": "指定本地日期范围（如特定活动日）作为峰时时段；与 days 可同时使用",
			},
			"start": map[string]any{
				"type":        "string",
				"description": "开始时间 HH:MM",
			},
			"end": map[string]any{
				"type":        "string",
				"description": "结束时间 HH:MM，允许 24:00；结束早于开始表示跨午夜",
			},
		},
		"required":             []string{"start", "end"},
		"additionalProperties": false,
	}
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"reset": map[string]any{
				"type":        "boolean",
				"description": "恢复系统默认峰谷时段（Asia/Shanghai，周一至周五 09:00-12:00、14:00-18:00）；不能与其他字段同时使用",
			},
			"enabled": map[string]any{
				"type":        "boolean",
				"description": "峰谷计费总开关；关闭后各模型按 peak_fallback（peak 或 off_peak，默认 off_peak）选择价格",
			},
			"timezone": map[string]any{
				"type":        "string",
				"description": "IANA 时区，例如 Asia/Shanghai、UTC",
			},
			"periods": map[string]any{
				"type":        "array",
				"items":       periodSchema,
				"description": "峰时时段列表；传入时整表替换，传 [] 表示没有峰时时段（全部按谷价），省略则保留原列表",
			},
			"off_peak_date_ranges": map[string]any{
				"type":        "array",
				"items":       peakDateRangeSchema("强制按谷价计费的日期范围"),
				"description": "强制按谷价计费的本地日期范围（例如节假日例外）；传入时整表替换，传 [] 清空，省略则保留原列表",
			},
		},
		"additionalProperties": false,
	}
}

func (s *server) registerPeakScheduleTools() {
	s.addTool(&tool{
		Name:        "get_peak_schedule",
		Description: "读取全局峰谷时段配置（billing_setting.peak_schedule）：总开关 enabled、IANA 时区 timezone、峰时时段 periods（days 0=周日…6=周六，或 date_ranges 指定日期；start/end 为 HH:MM，允许跨午夜，结束允许 24:00）、节假日谷价例外 off_peak_date_ranges。",
		InputSchema: map[string]any{
			"type":                 "object",
			"properties":           map[string]any{},
			"additionalProperties": false,
		},
		Handler: s.toolGetPeakSchedule,
	})
	s.addTool(&tool{
		Name:        "update_peak_schedule",
		Description: "更新全局峰谷时段配置，支持部分更新：只传需要修改的字段；periods 与 off_peak_date_ranges 传入时整表替换，传 [] 可清空；reset 可恢复默认配置。保存前会校验时区、星期、时间与日期范围。该配置影响所有使用 peak() 的模型计费表达式。",
		InputSchema: peakScheduleUpdateSchema(),
		Handler:     s.toolUpdatePeakSchedule,
	})
}

func (s *server) toolGetPeakSchedule(args json.RawMessage) (any, error) {
	if err := ensureBackend(); err != nil {
		return nil, err
	}
	return peakScheduleView(), nil
}

func (s *server) toolUpdatePeakSchedule(args json.RawMessage) (any, error) {
	var update peakScheduleUpdate
	if err := decodeArgs(args, &update); err != nil {
		return nil, fmt.Errorf("invalid arguments: %w", err)
	}
	if err := ensureBackend(); err != nil {
		return nil, err
	}
	return updatePeakSchedule(update)
}

func peakScheduleView() map[string]any {
	schedule := billing_setting.GetPeakSchedule()
	periods := schedule.Periods
	if periods == nil {
		periods = []billingexpr.PeakPeriod{}
	}
	offPeakDateRanges := schedule.OffPeakDateRanges
	if offPeakDateRanges == nil {
		offPeakDateRanges = []billingexpr.PeakDateRange{}
	}
	return map[string]any{
		"enabled":              schedule.IsEnabled(),
		"timezone":             schedule.Timezone,
		"periods":              periods,
		"off_peak_date_ranges": offPeakDateRanges,
	}
}

func applyPeakScheduleUpdate(current billingexpr.PeakSchedule, update peakScheduleUpdate) (billingexpr.PeakSchedule, error) {
	if update.Reset {
		if update.hasFields() {
			return billingexpr.PeakSchedule{}, errors.New("reset cannot be combined with other peak schedule fields")
		}
		return billingexpr.DefaultPeakSchedule(), nil
	}
	if !update.hasFields() {
		return billingexpr.PeakSchedule{}, errors.New("no peak schedule fields provided")
	}
	next := current.Clone()
	if update.Enabled != nil {
		enabled := *update.Enabled
		next.Enabled = &enabled
	}
	if update.Timezone != nil {
		next.Timezone = strings.TrimSpace(*update.Timezone)
	}
	if update.Periods != nil {
		next.Periods = append([]billingexpr.PeakPeriod(nil), (*update.Periods)...)
	}
	if update.OffPeakDateRanges != nil {
		next.OffPeakDateRanges = append([]billingexpr.PeakDateRange(nil), (*update.OffPeakDateRanges)...)
	}
	if err := billingexpr.ValidatePeakSchedule(next); err != nil {
		return billingexpr.PeakSchedule{}, fmt.Errorf("invalid peak schedule: %w", err)
	}
	return next, nil
}

func updatePeakSchedule(update peakScheduleUpdate) (any, error) {
	next, err := applyPeakScheduleUpdate(billing_setting.GetPeakSchedule(), update)
	if err != nil {
		return nil, err
	}
	encoded, err := common.Marshal(next)
	if err != nil {
		return nil, fmt.Errorf("encode peak schedule: %w", err)
	}
	if err := model.UpdateOption(billing_setting.PeakScheduleOption, string(encoded)); err != nil {
		return nil, fmt.Errorf("save peak schedule: %w", err)
	}
	return peakScheduleView(), nil
}
