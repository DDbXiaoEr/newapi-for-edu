package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"math"
	"sort"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/billing_setting"
)

type priceUpdate struct {
	ModelName string `json:"model_name"`
	Reset     bool   `json:"reset,omitempty"`

	ModelPrice           *float64 `json:"model_price,omitempty"`
	ModelRatio           *float64 `json:"model_ratio,omitempty"`
	CompletionRatio      *float64 `json:"completion_ratio,omitempty"`
	CacheRatio           *float64 `json:"cache_ratio,omitempty"`
	CreateCacheRatio     *float64 `json:"create_cache_ratio,omitempty"`
	ImageRatio           *float64 `json:"image_ratio,omitempty"`
	AudioRatio           *float64 `json:"audio_ratio,omitempty"`
	AudioCompletionRatio *float64 `json:"audio_completion_ratio,omitempty"`

	InputPricePerMillion      *float64 `json:"input_price_per_million,omitempty"`
	OutputPricePerMillion     *float64 `json:"output_price_per_million,omitempty"`
	CacheReadPricePerMillion  *float64 `json:"cache_read_price_per_million,omitempty"`
	CacheWritePricePerMillion *float64 `json:"cache_write_price_per_million,omitempty"`

	BillingMode       *string           `json:"billing_mode,omitempty"`
	BillingExpr       *string           `json:"billing_expr,omitempty"`
	PeakFallback      *string           `json:"peak_fallback,omitempty"`
	PluginBillingExpr map[string]string `json:"plugin_billing_expr,omitempty"`
}

func (p priceUpdate) hasOtherFields() bool {
	return p.ModelPrice != nil || p.ModelRatio != nil || p.CompletionRatio != nil ||
		p.CacheRatio != nil || p.CreateCacheRatio != nil || p.ImageRatio != nil ||
		p.AudioRatio != nil || p.AudioCompletionRatio != nil ||
		p.InputPricePerMillion != nil || p.OutputPricePerMillion != nil ||
		p.CacheReadPricePerMillion != nil || p.CacheWritePricePerMillion != nil ||
		p.BillingMode != nil || p.BillingExpr != nil || p.PeakFallback != nil ||
		p.PluginBillingExpr != nil
}

func (p priceUpdate) hasRatioFields() bool {
	return p.ModelRatio != nil || p.CompletionRatio != nil ||
		p.CacheRatio != nil || p.CreateCacheRatio != nil || p.ImageRatio != nil ||
		p.AudioRatio != nil || p.AudioCompletionRatio != nil ||
		p.InputPricePerMillion != nil || p.OutputPricePerMillion != nil ||
		p.CacheReadPricePerMillion != nil || p.CacheWritePricePerMillion != nil
}

func pricingNumberProp(description string) map[string]any {
	return map[string]any{
		"type":        "number",
		"minimum":     0,
		"description": description,
	}
}

func priceUpdateSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"model_name": map[string]any{
				"type":        "string",
				"description": "模型名称（精确匹配，例如 gpt-4o、claude-sonnet-4-20250514）",
			},
			"reset": map[string]any{
				"type":        "boolean",
				"description": "重置为系统内置默认定价；为 true 时不能同时传其他价格字段",
			},
			"model_price":      pricingNumberProp("按次固定价格（美元/次）。设置后会清除该模型的 token 倍率字段。"),
			"model_ratio":      pricingNumberProp("模型输入倍率。1 表示每百万 token 2 美元（按当前 QuotaPerUnit 换算）；通常更推荐直接使用 input_price_per_million。"),
			"completion_ratio": pricingNumberProp("输出/输入倍率（输出价格 = 输入价格 × completion_ratio）。"),
			"cache_ratio":      pricingNumberProp("缓存读取倍率（缓存读取价格 = 输入价格 × cache_ratio）。"),
			"create_cache_ratio": pricingNumberProp(
				"缓存写入倍率（缓存写入价格 = 输入价格 × create_cache_ratio）。",
			),
			"image_ratio":            pricingNumberProp("图片输入/输出倍率。"),
			"audio_ratio":            pricingNumberProp("音频输入倍率。"),
			"audio_completion_ratio": pricingNumberProp("音频输出/输入倍率。"),
			"input_price_per_million": map[string]any{
				"type":        "number",
				"minimum":     0,
				"description": "输入价格（美元/百万 token），自动换算为 model_ratio；不能与 model_ratio 同时传",
			},
			"output_price_per_million": map[string]any{
				"type":        "number",
				"minimum":     0,
				"description": "输出价格（美元/百万 token），自动换算为 completion_ratio；不能与 completion_ratio 同时传。仅传该字段时会沿用已有输入倍率换算。",
			},
			"cache_read_price_per_million": map[string]any{
				"type":        "number",
				"minimum":     0,
				"description": "缓存读取价格（美元/百万 token），自动换算为 cache_ratio；不能与 cache_ratio 同时传。",
			},
			"cache_write_price_per_million": map[string]any{
				"type":        "number",
				"minimum":     0,
				"description": "缓存写入价格（美元/百万 token），自动换算为 create_cache_ratio；不能与 create_cache_ratio 同时传。",
			},
			"billing_mode": map[string]any{
				"type":        "string",
				"enum":        []string{billing_setting.BillingModeRatio, billing_setting.BillingModeTieredExpr},
				"description": "计费模式：ratio（传统倍率/按次）或 tiered_expr（表达式/阶梯计费）。",
			},
			"billing_expr": map[string]any{
				"type":        "string",
				"description": "表达式计费公式（billing_mode 未指定时自动切换为 tiered_expr）。峰谷定价可使用 peak() / !peak() 分支，例如 peak() ? tier(\"peak\", p * 3 + c * 9) : tier(\"off_peak\", p * 1.5 + c * 4.5)。",
			},
			"peak_fallback": map[string]any{
				"type":        "string",
				"enum":        []string{billing_setting.PeakFallbackPeak, billing_setting.PeakFallbackOffPeak, ""},
				"description": "仅适用于 tiered_expr 且使用 peak() 的模型：全局峰谷计费关闭时使用的价格，peak=峰价，off_peak=谷价（默认）；传空字符串清除该模型设置。",
			},
			"plugin_billing_expr": map[string]any{
				"type":                 "object",
				"additionalProperties": map[string]any{"type": "string"},
				"description":          "按插件 key 覆盖的计费表达式，例如 {\"doubao\": \"...\"}。",
			},
		},
		"required":             []string{"model_name"},
		"additionalProperties": false,
	}
}

func (s *server) registerPricingTools() {
	s.addTool(&tool{
		Name:        "list_unpriced_models",
		Description: "列出已启用渠道中尚未配置价格的模型。判定与后台“未设置价格”页一致：没有配置 ModelPrice/ModelRatio 且不是表达式计费（tiered_expr）即视为未设置价格。",
		InputSchema: map[string]any{
			"type":                 "object",
			"properties":           map[string]any{},
			"additionalProperties": false,
		},
		Handler: s.toolListUnpricedModels,
	})
	s.addTool(&tool{
		Name:        "set_model_prices",
		Description: "批量设置或更新模型价格，所有条目在同一事务中提交，任一模型校验失败则全部回滚。支持按百万 token 美元价格（input/output/cache_read/cache_write_price_per_million）自动换算倍率，也支持直接设置 model_ratio、completion_ratio、model_price、billing_expr 或 peak_fallback（峰谷关闭时的模型兜底价格）。只传需要修改的字段时会保留该模型其他已配置定价字段。",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"prices": map[string]any{
					"type":        "array",
					"minItems":    1,
					"description": "要设置价格的模型列表",
					"items":       priceUpdateSchema(),
				},
			},
			"required":             []string{"prices"},
			"additionalProperties": false,
		},
		Handler: s.toolSetModelPrices,
	})
	s.addTool(&tool{
		Name:        "update_model_price",
		Description: "设置单个指定模型的价格，参数与 set_model_prices 中单个条目一致。只传需要修改的字段时会保留该模型其他已配置定价字段。",
		InputSchema: priceUpdateSchema(),
		Handler:     s.toolUpdateModelPrice,
	})
	s.addTool(&tool{
		Name:        "get_model_pricing",
		Description: "查询一个或多个模型当前的已配置定价（configured）和生效定价（effective），不传 model_names 时返回全部已有定价记录的模型。",
		InputSchema: map[string]any{
			"type": "object",
			"properties": map[string]any{
				"model_names": map[string]any{
					"type":        "array",
					"items":       map[string]any{"type": "string"},
					"description": "可选：要查询的模型名称列表；留空则返回全部",
				},
			},
			"additionalProperties": false,
		},
		Handler: s.toolGetModelPricing,
	})
}

func decodeArgs(args json.RawMessage, target any) error {
	if len(args) == 0 || string(args) == "null" {
		return nil
	}
	return common.Unmarshal(args, target)
}

func (s *server) toolListUnpricedModels(args json.RawMessage) (any, error) {
	if err := ensureBackend(); err != nil {
		return nil, err
	}
	return listUnpricedModels()
}

func (s *server) toolSetModelPrices(args json.RawMessage) (any, error) {
	var request struct {
		Prices []priceUpdate `json:"prices"`
	}
	if err := decodeArgs(args, &request); err != nil {
		return nil, fmt.Errorf("invalid arguments: %w", err)
	}
	if len(request.Prices) == 0 {
		return nil, errors.New("prices must contain at least one model pricing entry")
	}
	if err := ensureBackend(); err != nil {
		return nil, err
	}
	return updateModelPrices(request.Prices)
}

func (s *server) toolUpdateModelPrice(args json.RawMessage) (any, error) {
	var update priceUpdate
	if err := decodeArgs(args, &update); err != nil {
		return nil, fmt.Errorf("invalid arguments: %w", err)
	}
	if err := ensureBackend(); err != nil {
		return nil, err
	}
	return updateModelPrices([]priceUpdate{update})
}

func (s *server) toolGetModelPricing(args json.RawMessage) (any, error) {
	var request struct {
		ModelNames []string `json:"model_names"`
	}
	if err := decodeArgs(args, &request); err != nil {
		return nil, fmt.Errorf("invalid arguments: %w", err)
	}
	if err := ensureBackend(); err != nil {
		return nil, err
	}
	return getModelPricing(request.ModelNames)
}

func listUnpricedModels() (any, error) {
	var names []string
	if err := model.DB.Table("abilities").Where("enabled = ?", true).Distinct("model").Pluck("model", &names).Error; err != nil {
		return nil, fmt.Errorf("query enabled models: %w", err)
	}
	if len(names) == 0 {
		return map[string]any{
			"count":                0,
			"total_enabled_models": 0,
			"models":               []string{},
		}, nil
	}
	snapshot, err := model.GetModelPricingSnapshot(names)
	if err != nil {
		return nil, err
	}
	unpriced := make([]string, 0)
	for _, entry := range snapshot.Entries {
		if pricingIsUnset(entry) {
			unpriced = append(unpriced, entry.ModelName)
		}
	}
	sort.Strings(unpriced)
	return map[string]any{
		"count":                len(unpriced),
		"total_enabled_models": len(names),
		"models":               unpriced,
	}, nil
}

// pricingIsUnset mirrors the admin pricing page's "unset prices" definition:
// a model is priced if it has a saved ModelPrice or ModelRatio, or uses
// expression billing (including built-in expressions).
func pricingIsUnset(entry model.ModelPricingEntry) bool {
	if mode, ok := entry.Configured["billing_setting.billing_mode"].(string); ok && mode == billing_setting.BillingModeTieredExpr {
		return false
	}
	if mode, ok := entry.Effective["billing_setting.billing_mode"].(string); ok && mode == billing_setting.BillingModeTieredExpr {
		return false
	}
	if _, ok := entry.Configured["ModelPrice"]; ok {
		return false
	}
	if _, ok := entry.Configured["ModelRatio"]; ok {
		return false
	}
	return true
}

func getModelPricing(names []string) (any, error) {
	snapshot, err := model.GetModelPricingSnapshot(names)
	if err != nil {
		return nil, err
	}
	entries := make([]map[string]any, 0, len(snapshot.Entries))
	for _, entry := range snapshot.Entries {
		entries = append(entries, formatPricingEntry(entry))
	}
	return map[string]any{
		"count":   len(entries),
		"entries": entries,
	}, nil
}

func updateModelPrices(items []priceUpdate) (any, error) {
	names := make([]string, 0, len(items))
	seen := make(map[string]bool, len(items))
	for i := range items {
		items[i].ModelName = strings.TrimSpace(items[i].ModelName)
		name := items[i].ModelName
		if name == "" {
			return nil, fmt.Errorf("prices[%d]: model_name is required", i)
		}
		if seen[name] {
			return nil, fmt.Errorf("duplicate model_name in request: %s", name)
		}
		seen[name] = true
		names = append(names, name)
	}
	snapshot, err := model.GetModelPricingSnapshot(names)
	if err != nil {
		return nil, err
	}
	entryByName := make(map[string]model.ModelPricingEntry, len(snapshot.Entries))
	for _, entry := range snapshot.Entries {
		entryByName[entry.ModelName] = entry
	}

	changes := make([]model.ModelPricingChange, 0, len(items))
	for i, item := range items {
		entry, ok := entryByName[item.ModelName]
		if !ok {
			return nil, fmt.Errorf("prices[%d]: model %s not found in pricing snapshot", i, item.ModelName)
		}
		change := model.ModelPricingChange{
			ModelName:       item.ModelName,
			ExpectedVersion: entry.Version,
		}
		if item.Reset {
			if item.hasOtherFields() {
				return nil, fmt.Errorf("%s: reset cannot be combined with other pricing fields", item.ModelName)
			}
			change.Reset = true
			change.Pricing = model.PricingValues{}
			changes = append(changes, change)
			continue
		}
		draft := clonePricingValues(entry.Configured)
		if err := applyPriceUpdate(draft, item); err != nil {
			return nil, fmt.Errorf("%s: %w", item.ModelName, err)
		}
		if len(draft) == 0 {
			return nil, fmt.Errorf("%s: no pricing fields provided", item.ModelName)
		}
		change.Pricing = draft
		changes = append(changes, change)
	}

	if err := model.UpdateModelPricing(changes); err != nil {
		return nil, err
	}
	updated, err := model.GetModelPricingSnapshot(names)
	if err != nil {
		return nil, err
	}
	entries := make([]map[string]any, 0, len(updated.Entries))
	for _, entry := range updated.Entries {
		entries = append(entries, formatPricingEntry(entry))
	}
	return map[string]any{
		"updated_count":  len(names),
		"updated_models": names,
		"entries":        entries,
	}, nil
}

func formatPricingEntry(entry model.ModelPricingEntry) map[string]any {
	return map[string]any{
		"model_name": entry.ModelName,
		"version":    entry.Version,
		"configured": map[string]any(entry.Configured),
		"effective":  map[string]any(entry.Effective),
	}
}

func clonePricingValues(values model.PricingValues) model.PricingValues {
	result := make(model.PricingValues, len(values))
	for key, value := range values {
		if key == billing_setting.PluginBillingExprOption {
			if variants, ok := value.(map[string]any); ok {
				copied := make(map[string]any, len(variants))
				maps.Copy(copied, variants)
				result[key] = copied
				continue
			}
		}
		result[key] = value
	}
	return result
}

func validateNonNegativeNumber(field string, value float64) error {
	if math.IsNaN(value) || math.IsInf(value, 0) || value < 0 {
		return fmt.Errorf("%s must be a finite, non-negative number", field)
	}
	return nil
}

func ratioFromInputPricePerMillion(pricePerMillion float64) (float64, error) {
	if err := validateNonNegativeNumber("input_price_per_million", pricePerMillion); err != nil {
		return 0, err
	}
	if common.QuotaPerUnit <= 0 || math.IsNaN(common.QuotaPerUnit) || math.IsInf(common.QuotaPerUnit, 0) {
		return 0, errors.New("QuotaPerUnit is invalid; cannot convert per-million price to model ratio")
	}
	return pricePerMillion * common.QuotaPerUnit / 1_000_000, nil
}

func inputPricePerMillionFromRatio(ratio float64) (float64, error) {
	if common.QuotaPerUnit <= 0 || math.IsNaN(common.QuotaPerUnit) || math.IsInf(common.QuotaPerUnit, 0) {
		return 0, errors.New("QuotaPerUnit is invalid; cannot convert model ratio to per-million price")
	}
	return ratio * 1_000_000 / common.QuotaPerUnit, nil
}

func currentRatio(draft model.PricingValues) (float64, bool) {
	value, ok := draft["ModelRatio"]
	if !ok {
		return 0, false
	}
	number, ok := value.(float64)
	return number, ok
}

func applyPriceUpdate(draft model.PricingValues, update priceUpdate) error {
	hasFixedPrice := update.ModelPrice != nil
	hasRatioFields := update.hasRatioFields()
	hasExpr := update.BillingExpr != nil || update.PluginBillingExpr != nil
	explicitTiered := update.BillingMode != nil && *update.BillingMode == billing_setting.BillingModeTieredExpr
	explicitRatioMode := update.BillingMode != nil && *update.BillingMode == billing_setting.BillingModeRatio

	if update.BillingMode != nil && !explicitTiered && !explicitRatioMode {
		return fmt.Errorf("invalid billing_mode %q: must be %q or %q", *update.BillingMode, billing_setting.BillingModeRatio, billing_setting.BillingModeTieredExpr)
	}
	if hasFixedPrice && hasRatioFields {
		return errors.New("model_price cannot be combined with ratio or per-million price fields")
	}
	if (explicitTiered || update.BillingExpr != nil) && (hasFixedPrice || hasRatioFields) {
		return errors.New("billing_expr/tiered_expr cannot be combined with model_price or token ratio fields")
	}
	if explicitRatioMode && update.BillingExpr != nil {
		return errors.New("billing_expr cannot be combined with billing_mode=ratio")
	}
	if update.PeakFallback != nil && (hasFixedPrice || hasRatioFields || explicitRatioMode) {
		return errors.New("peak_fallback only applies to tiered_expr billing expressions")
	}
	peakFallback := ""
	if update.PeakFallback != nil {
		peakFallback = strings.TrimSpace(*update.PeakFallback)
		if peakFallback != "" && peakFallback != billing_setting.PeakFallbackPeak && peakFallback != billing_setting.PeakFallbackOffPeak {
			return fmt.Errorf("invalid peak_fallback %q: must be %q, %q or empty", *update.PeakFallback, billing_setting.PeakFallbackPeak, billing_setting.PeakFallbackOffPeak)
		}
	}
	if update.InputPricePerMillion != nil && update.ModelRatio != nil {
		return errors.New("input_price_per_million cannot be combined with model_ratio")
	}
	if update.OutputPricePerMillion != nil && update.CompletionRatio != nil {
		return errors.New("output_price_per_million cannot be combined with completion_ratio")
	}
	if update.CacheReadPricePerMillion != nil && update.CacheRatio != nil {
		return errors.New("cache_read_price_per_million cannot be combined with cache_ratio")
	}
	if update.CacheWritePricePerMillion != nil && update.CreateCacheRatio != nil {
		return errors.New("cache_write_price_per_million cannot be combined with create_cache_ratio")
	}

	needsInputPrice := update.OutputPricePerMillion != nil || update.CacheReadPricePerMillion != nil || update.CacheWritePricePerMillion != nil

	if hasFixedPrice {
		if err := validateNonNegativeNumber("model_price", *update.ModelPrice); err != nil {
			return err
		}
		draft["ModelPrice"] = *update.ModelPrice
		for _, key := range []string{"ModelRatio", "CompletionRatio", "CacheRatio", "CreateCacheRatio", "ImageRatio", "AudioRatio", "AudioCompletionRatio"} {
			delete(draft, key)
		}
		draft["billing_setting.billing_mode"] = billing_setting.BillingModeRatio
		delete(draft, "billing_setting.billing_expr")
		if update.PluginBillingExpr == nil {
			delete(draft, billing_setting.PluginBillingExprOption)
		}
	} else if hasRatioFields {
		delete(draft, "ModelPrice")
		draft["billing_setting.billing_mode"] = billing_setting.BillingModeRatio
		delete(draft, "billing_setting.billing_expr")

		if update.InputPricePerMillion != nil {
			ratio, err := ratioFromInputPricePerMillion(*update.InputPricePerMillion)
			if err != nil {
				return err
			}
			draft["ModelRatio"] = ratio
		} else if update.ModelRatio != nil {
			if err := validateNonNegativeNumber("model_ratio", *update.ModelRatio); err != nil {
				return err
			}
			draft["ModelRatio"] = *update.ModelRatio
		} else if needsInputPrice {
			ratio, ok := currentRatio(draft)
			if !ok || ratio <= 0 {
				return errors.New("output/cache per-million prices require an existing positive model_ratio or input_price_per_million")
			}
		}

		ratio, hasRatio := currentRatio(draft)
		if !hasRatio {
			return errors.New("model_ratio or input_price_per_million is required when setting ratio-based pricing")
		}
		inputUSD, err := inputPricePerMillionFromRatio(ratio)
		if err != nil {
			return err
		}

		if update.OutputPricePerMillion != nil {
			if err := validateNonNegativeNumber("output_price_per_million", *update.OutputPricePerMillion); err != nil {
				return err
			}
			if inputUSD <= 0 {
				return errors.New("output_price_per_million requires a positive input price")
			}
			draft["CompletionRatio"] = *update.OutputPricePerMillion / inputUSD
		} else if update.CompletionRatio != nil {
			if err := validateNonNegativeNumber("completion_ratio", *update.CompletionRatio); err != nil {
				return err
			}
			draft["CompletionRatio"] = *update.CompletionRatio
		}

		if update.CacheReadPricePerMillion != nil {
			if err := validateNonNegativeNumber("cache_read_price_per_million", *update.CacheReadPricePerMillion); err != nil {
				return err
			}
			if inputUSD <= 0 {
				return errors.New("cache_read_price_per_million requires a positive input price")
			}
			draft["CacheRatio"] = *update.CacheReadPricePerMillion / inputUSD
		} else if update.CacheRatio != nil {
			if err := validateNonNegativeNumber("cache_ratio", *update.CacheRatio); err != nil {
				return err
			}
			draft["CacheRatio"] = *update.CacheRatio
		}

		if update.CacheWritePricePerMillion != nil {
			if err := validateNonNegativeNumber("cache_write_price_per_million", *update.CacheWritePricePerMillion); err != nil {
				return err
			}
			if inputUSD <= 0 {
				return errors.New("cache_write_price_per_million requires a positive input price")
			}
			draft["CreateCacheRatio"] = *update.CacheWritePricePerMillion / inputUSD
		} else if update.CreateCacheRatio != nil {
			if err := validateNonNegativeNumber("create_cache_ratio", *update.CreateCacheRatio); err != nil {
				return err
			}
			draft["CreateCacheRatio"] = *update.CreateCacheRatio
		}

		for field, value := range map[string]*float64{
			"image_ratio":            update.ImageRatio,
			"audio_ratio":            update.AudioRatio,
			"audio_completion_ratio": update.AudioCompletionRatio,
		} {
			if value == nil {
				continue
			}
			if err := validateNonNegativeNumber(field, *value); err != nil {
				return err
			}
			key := map[string]string{
				"image_ratio":            "ImageRatio",
				"audio_ratio":            "AudioRatio",
				"audio_completion_ratio": "AudioCompletionRatio",
			}[field]
			draft[key] = *value
		}
	} else {
		// Only non-base fields (billing_mode/expression/peak fallback/plugin expression) or nothing were provided.
		if !hasExpr && update.BillingMode == nil && update.PeakFallback == nil {
			return errors.New("no pricing fields provided")
		}
		if explicitTiered || update.BillingExpr != nil {
			for _, key := range []string{"ModelPrice", "ModelRatio", "CompletionRatio", "CacheRatio", "CreateCacheRatio", "ImageRatio", "AudioRatio", "AudioCompletionRatio"} {
				delete(draft, key)
			}
		}
		if update.BillingMode != nil {
			draft["billing_setting.billing_mode"] = *update.BillingMode
		}
		if update.BillingExpr != nil {
			draft["billing_setting.billing_mode"] = billing_setting.BillingModeTieredExpr
			draft["billing_setting.billing_expr"] = *update.BillingExpr
		}
	}

	if update.PeakFallback != nil {
		if peakFallback == "" {
			delete(draft, billing_setting.PeakFallbackOption)
		} else {
			draft[billing_setting.PeakFallbackOption] = peakFallback
		}
	}

	if update.PluginBillingExpr != nil {
		variants := make(map[string]any, len(update.PluginBillingExpr))
		for key, expression := range update.PluginBillingExpr {
			variants[key] = expression
		}
		draft[billing_setting.PluginBillingExprOption] = variants
	}

	return nil
}
