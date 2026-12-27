package main

import (
	"bytes"
	"encoding/json"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/billing_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func floatPtr(value float64) *float64 { return &value }
func stringPtr(value string) *string  { return &value }

func TestRatioConversionFromPerMillionPrices(t *testing.T) {
	originalQuota := common.QuotaPerUnit
	common.QuotaPerUnit = 500_000
	t.Cleanup(func() { common.QuotaPerUnit = originalQuota })

	ratio, err := ratioFromInputPricePerMillion(1.25)
	require.NoError(t, err)
	assert.InDelta(t, 0.625, ratio, 1e-12)

	price, err := inputPricePerMillionFromRatio(ratio)
	require.NoError(t, err)
	assert.InDelta(t, 1.25, price, 1e-12)
}

func TestApplyPriceUpdateTokenPrices(t *testing.T) {
	originalQuota := common.QuotaPerUnit
	common.QuotaPerUnit = 500_000
	t.Cleanup(func() { common.QuotaPerUnit = originalQuota })

	draft := model.PricingValues{}
	err := applyPriceUpdate(draft, priceUpdate{
		InputPricePerMillion:     floatPtr(1.25),
		OutputPricePerMillion:    floatPtr(10),
		CacheReadPricePerMillion: floatPtr(0.125),
	})
	require.NoError(t, err)
	assert.InDelta(t, 0.625, draft["ModelRatio"], 1e-12)
	assert.InDelta(t, 8, draft["CompletionRatio"], 1e-12)
	assert.InDelta(t, 0.1, draft["CacheRatio"], 1e-12)
	assert.Equal(t, billing_setting.BillingModeRatio, draft["billing_setting.billing_mode"])
	_, hasPrice := draft["ModelPrice"]
	assert.False(t, hasPrice)
}

func TestApplyPriceUpdateFixedPriceClearsRatioFields(t *testing.T) {
	draft := model.PricingValues{
		"ModelRatio":      1.25,
		"CompletionRatio": 4.0,
	}
	err := applyPriceUpdate(draft, priceUpdate{ModelPrice: floatPtr(0.04)})
	require.NoError(t, err)
	assert.Equal(t, 0.04, draft["ModelPrice"])
	assert.NotContains(t, draft, "ModelRatio")
	assert.NotContains(t, draft, "CompletionRatio")
	assert.Equal(t, billing_setting.BillingModeRatio, draft["billing_setting.billing_mode"])
}

func TestApplyPriceUpdateOutputOnlyUsesExistingRatio(t *testing.T) {
	originalQuota := common.QuotaPerUnit
	common.QuotaPerUnit = 500_000
	t.Cleanup(func() { common.QuotaPerUnit = originalQuota })

	draft := model.PricingValues{"ModelRatio": 0.625}
	err := applyPriceUpdate(draft, priceUpdate{OutputPricePerMillion: floatPtr(10)})
	require.NoError(t, err)
	assert.InDelta(t, 8, draft["CompletionRatio"], 1e-12)
}

func TestApplyPriceUpdateRejectsConflictingModes(t *testing.T) {
	draft := model.PricingValues{}
	err := applyPriceUpdate(draft, priceUpdate{
		ModelPrice: floatPtr(0.04),
		ModelRatio: floatPtr(1),
	})
	require.Error(t, err)

	err = applyPriceUpdate(draft, priceUpdate{
		BillingMode: stringPtr(billing_setting.BillingModeTieredExpr),
		ModelPrice:  floatPtr(0.04),
	})
	require.Error(t, err)

	err = applyPriceUpdate(draft, priceUpdate{
		ModelRatio:  floatPtr(1),
		BillingExpr: stringPtr("p * 2"),
	})
	require.Error(t, err)
}

func TestApplyPriceUpdateExpressionMode(t *testing.T) {
	draft := model.PricingValues{"ModelRatio": 1.0}
	err := applyPriceUpdate(draft, priceUpdate{
		BillingExpr: stringPtr("p * 2 + c * 3"),
	})
	require.NoError(t, err)
	assert.Equal(t, billing_setting.BillingModeTieredExpr, draft["billing_setting.billing_mode"])
	assert.Equal(t, "p * 2 + c * 3", draft["billing_setting.billing_expr"])
	assert.NotContains(t, draft, "ModelRatio")
}

func TestApplyPriceUpdatePeakFallback(t *testing.T) {
	draft := model.PricingValues{
		"billing_setting.billing_mode": billing_setting.BillingModeTieredExpr,
		"billing_setting.billing_expr": "peak() ? tier(\"peak\", p * 3) : tier(\"off_peak\", p * 2)",
	}
	err := applyPriceUpdate(draft, priceUpdate{PeakFallback: stringPtr(billing_setting.PeakFallbackPeak)})
	require.NoError(t, err)
	assert.Equal(t, billing_setting.PeakFallbackPeak, draft[billing_setting.PeakFallbackOption])

	draft2 := model.PricingValues{
		"billing_setting.billing_mode":     billing_setting.BillingModeTieredExpr,
		billing_setting.PeakFallbackOption: billing_setting.PeakFallbackPeak,
	}
	err = applyPriceUpdate(draft2, priceUpdate{PeakFallback: stringPtr("")})
	require.NoError(t, err)
	assert.NotContains(t, draft2, billing_setting.PeakFallbackOption)

	err = applyPriceUpdate(draft, priceUpdate{PeakFallback: stringPtr("mid")})
	require.Error(t, err)

	err = applyPriceUpdate(draft, priceUpdate{
		ModelPrice:   floatPtr(0.04),
		PeakFallback: stringPtr(billing_setting.PeakFallbackPeak),
	})
	require.Error(t, err)
}

func TestPriceUpdateSchemaIncludesPeakFallback(t *testing.T) {
	properties, ok := priceUpdateSchema()["properties"].(map[string]any)
	require.True(t, ok)
	fallback, ok := properties["peak_fallback"].(map[string]any)
	require.True(t, ok)
	assert.Equal(t, []string{
		billing_setting.PeakFallbackPeak,
		billing_setting.PeakFallbackOffPeak,
		"",
	}, fallback["enum"])
}

func TestPeakScheduleSchemaAndDefaults(t *testing.T) {
	properties, ok := peakScheduleUpdateSchema()["properties"].(map[string]any)
	require.True(t, ok)
	for _, field := range []string{"reset", "enabled", "timezone", "periods", "off_peak_date_ranges"} {
		assert.Contains(t, properties, field)
	}
	view := peakScheduleView()
	assert.Equal(t, true, view["enabled"])
	assert.Equal(t, "Asia/Shanghai", view["timezone"])
}

func TestPricingIsUnset(t *testing.T) {
	cases := []struct {
		name      string
		entry     model.ModelPricingEntry
		wantUnset bool
	}{
		{name: "empty", entry: model.ModelPricingEntry{}, wantUnset: true},
		{
			name:      "ratio configured",
			entry:     model.ModelPricingEntry{Configured: model.PricingValues{"ModelRatio": 1.0}},
			wantUnset: false,
		},
		{
			name:      "fixed price configured",
			entry:     model.ModelPricingEntry{Configured: model.PricingValues{"ModelPrice": 0.04}},
			wantUnset: false,
		},
		{
			name:      "explicit expression mode",
			entry:     model.ModelPricingEntry{Configured: model.PricingValues{"billing_setting.billing_mode": "tiered_expr"}},
			wantUnset: false,
		},
		{
			name: "builtin expression mode",
			entry: model.ModelPricingEntry{
				ModelPricingDescription: model.ModelPricingDescription{
					Effective: model.PricingValues{"billing_setting.billing_mode": "tiered_expr"},
				},
			},
			wantUnset: false,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.wantUnset, pricingIsUnset(tc.entry))
		})
	}
}

func TestServerInitializeAndToolsList(t *testing.T) {
	input := strings.Join([]string{
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}`,
	}, "\n") + "\n"
	var output bytes.Buffer
	srv := newServer(strings.NewReader(input), &output)
	require.NoError(t, srv.run())

	lines := strings.Split(strings.TrimSpace(output.String()), "\n")
	require.Len(t, lines, 2)

	var initResp struct {
		Result struct {
			ProtocolVersion string `json:"protocolVersion"`
			Capabilities    struct {
				Tools map[string]any `json:"tools"`
			} `json:"capabilities"`
		} `json:"result"`
	}
	require.NoError(t, common.Unmarshal([]byte(lines[0]), &initResp))
	assert.Equal(t, "2025-03-26", initResp.Result.ProtocolVersion)
	assert.NotNil(t, initResp.Result.Capabilities.Tools)

	var listResp struct {
		Result struct {
			Tools []struct {
				Name        string         `json:"name"`
				InputSchema map[string]any `json:"inputSchema"`
			} `json:"tools"`
		} `json:"result"`
	}
	require.NoError(t, json.Unmarshal([]byte(lines[1]), &listResp))
	names := make([]string, 0, len(listResp.Result.Tools))
	for _, item := range listResp.Result.Tools {
		names = append(names, item.Name)
		assert.NotEmpty(t, item.InputSchema)
	}
	assert.ElementsMatch(t, []string{
		"list_unpriced_models",
		"set_model_prices",
		"update_model_price",
		"get_model_pricing",
		"get_peak_schedule",
		"update_peak_schedule",
	}, names)
}
