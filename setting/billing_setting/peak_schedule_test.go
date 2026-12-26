package billing_setting_test

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/pkg/billingexpr"
	"github.com/QuantumNous/new-api/setting/billing_setting"
	"github.com/QuantumNous/new-api/setting/config"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPeakScheduleOptionValidation(t *testing.T) {
	require.NoError(t, billing_setting.ValidatePeakScheduleJSON(billing_setting.GetPeakScheduleJSON()))
	assert.Error(t, billing_setting.ValidatePeakScheduleJSON(`{"timezone":"Mars/Olympus","periods":[]}`))
	assert.Error(t, billing_setting.ValidatePeakScheduleJSON(`{"timezone":"UTC","periods":[{"days":[],"start":"09:00","end":"10:00"}]}`))
	assert.Error(t, billing_setting.ValidatePeakScheduleJSON(`not-json`))
	assert.NoError(t, billing_setting.ValidatePeakScheduleJSON(`{"timezone":"UTC","periods":[{"days":[0,1,2,3,4,5,6],"start":"00:00","end":"24:00"}]}`))
}

func TestPeakDisabledUsesPerModelFallback(t *testing.T) {
	settings := config.GlobalConfig.Get("billing_setting").(*billing_setting.BillingSetting)
	saved := *settings
	t.Cleanup(func() { *settings = saved })
	enabled := false
	*settings = billing_setting.BillingSetting{
		PeakSchedule: billingexpr.PeakSchedule{
			Enabled:  &enabled,
			Timezone: "UTC",
			Periods:  []billingexpr.PeakPeriod{{Days: []int{1}, Start: "09:00", End: "10:00"}},
		},
		PeakFallback: map[string]string{
			"peak-model":     billing_setting.PeakFallbackPeak,
			"off_peak-model": billing_setting.PeakFallbackOffPeak,
		},
	}
	now := time.Date(2026, 9, 7, 12, 0, 0, 0, time.UTC)
	assert.False(t, billing_setting.GetPeakSchedule().IsPeakAt(time.Date(2026, 9, 7, 9, 30, 0, 0, time.UTC)))

	peakSchedule := billing_setting.GetPeakScheduleForModel("peak-model")
	assert.True(t, peakSchedule.IsEnabled())
	assert.True(t, peakSchedule.IsPeakAt(now))
	assert.Equal(t, billing_setting.PeakFallbackPeak, billing_setting.GetPeakFallback("peak-model"))

	offPeakSchedule := billing_setting.GetPeakScheduleForModel("off_peak-model")
	assert.True(t, offPeakSchedule.IsEnabled())
	assert.False(t, offPeakSchedule.IsPeakAt(now))
	assert.Equal(t, billing_setting.PeakFallbackOffPeak, billing_setting.GetPeakFallback("off_peak-model"))
	assert.Equal(t, billing_setting.PeakFallbackOffPeak, billing_setting.GetPeakFallback("unset-model"))
}
