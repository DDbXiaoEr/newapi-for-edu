package billingexpr_test

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/pkg/billingexpr"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPeakScheduleValidation(t *testing.T) {
	require.NoError(t, billingexpr.ValidatePeakSchedule(billingexpr.DefaultPeakSchedule()))
	for _, tc := range []struct {
		name     string
		schedule billingexpr.PeakSchedule
	}{
		{"invalid timezone", billingexpr.PeakSchedule{Timezone: "Mars/Olympus", Periods: []billingexpr.PeakPeriod{{Days: []int{1}, Start: "09:00", End: "10:00"}}}},
		{"server local timezone", billingexpr.PeakSchedule{Timezone: "Local", Periods: []billingexpr.PeakPeriod{{Days: []int{1}, Start: "09:00", End: "10:00"}}}},
		{"missing weekdays", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Start: "09:00", End: "10:00"}}}},
		{"duplicate weekday", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Days: []int{1, 1}, Start: "09:00", End: "10:00"}}}},
		{"weekday out of range", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Days: []int{7}, Start: "09:00", End: "10:00"}}}},
		{"invalid start", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Days: []int{1}, Start: "24:00", End: "10:00"}}}},
		{"invalid end", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Days: []int{1}, Start: "09:00", End: "25:00"}}}},
		{"empty range", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Days: []int{1}, Start: "09:00", End: "09:00"}}}},
		{"invalid peak date", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{DateRanges: []billingexpr.PeakDateRange{{Start: "2026-13-01"}}, Start: "09:00", End: "10:00"}}}},
		{"peak date end before start", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{DateRanges: []billingexpr.PeakDateRange{{Start: "2026-10-07", End: "2026-10-01"}}, Start: "09:00", End: "10:00"}}}},
		{"invalid off-peak date", billingexpr.PeakSchedule{Timezone: "UTC", Periods: []billingexpr.PeakPeriod{{Days: []int{1}, Start: "09:00", End: "10:00"}}, OffPeakDateRanges: []billingexpr.PeakDateRange{{Start: "holiday"}}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			assert.Error(t, billingexpr.ValidatePeakSchedule(tc.schedule))
		})
	}
}

func TestPeakScheduleBoundariesAndOvernight(t *testing.T) {
	enabled := true
	assert.True(t, billingexpr.PeakSchedule{}.IsEnabled())
	assert.False(t, billingexpr.PeakSchedule{Enabled: &enabled}.IsPeakAt(time.Time{}))
	disabled := false
	disabledSchedule := billingexpr.DefaultPeakSchedule()
	disabledSchedule.Enabled = &disabled
	assert.False(t, disabledSchedule.IsPeakAt(time.Date(2026, 9, 7, 10, 0, 0, 0, time.FixedZone("CST", 8*3600))))
	schedule := billingexpr.DefaultPeakSchedule()
	for _, tc := range []struct {
		at   string
		peak bool
	}{
		{"2026-09-07T08:59:59+08:00", false},
		{"2026-09-07T09:00:00+08:00", true},
		{"2026-09-07T11:59:59+08:00", true},
		{"2026-09-07T12:00:00+08:00", false},
		{"2026-09-07T14:00:00+08:00", true},
		{"2026-09-07T17:59:59+08:00", true},
		{"2026-09-07T18:00:00+08:00", false},
		{"2026-09-12T10:00:00+08:00", false},
		{"2026-09-07T01:00:00Z", true},
	} {
		t.Run(tc.at, func(t *testing.T) {
			now, err := time.Parse(time.RFC3339, tc.at)
			require.NoError(t, err)
			assert.Equal(t, tc.peak, schedule.IsPeakAt(now))
		})
	}

	overnight := billingexpr.PeakSchedule{
		Timezone: "UTC",
		Periods:  []billingexpr.PeakPeriod{{Days: []int{1}, Start: "22:00", End: "06:00"}},
	}
	require.NoError(t, billingexpr.ValidatePeakSchedule(overnight))
	assert.True(t, overnight.IsPeakAt(time.Date(2026, 9, 7, 22, 0, 0, 0, time.UTC)))
	assert.True(t, overnight.IsPeakAt(time.Date(2026, 9, 8, 5, 59, 59, 0, time.UTC)))
	assert.False(t, overnight.IsPeakAt(time.Date(2026, 9, 8, 6, 0, 0, 0, time.UTC)))
	assert.False(t, overnight.IsPeakAt(time.Date(2026, 9, 8, 22, 0, 0, 0, time.UTC)))
	assert.False(t, overnight.IsPeakAt(time.Date(2026, 9, 7, 21, 59, 59, 0, time.UTC)))
}

func TestPeakScheduleDateRangesAndOffPeakExceptions(t *testing.T) {
	dateSchedule := billingexpr.PeakSchedule{
		Timezone: "Asia/Shanghai",
		Periods: []billingexpr.PeakPeriod{{
			DateRanges: []billingexpr.PeakDateRange{{Start: "2026-10-01", End: "2026-10-07"}},
			Start:      "09:00",
			End:        "18:00",
		}},
	}
	require.NoError(t, billingexpr.ValidatePeakSchedule(dateSchedule))
	cst := time.FixedZone("CST", 8*3600)
	assert.True(t, dateSchedule.IsPeakAt(time.Date(2026, 10, 1, 10, 0, 0, 0, cst)))
	assert.True(t, dateSchedule.IsPeakAt(time.Date(2026, 10, 7, 17, 59, 59, 0, cst)))
	assert.False(t, dateSchedule.IsPeakAt(time.Date(2026, 10, 8, 10, 0, 0, 0, cst)))

	// A holiday override forces an otherwise weekly peak weekday to off-peak.
	weekly := billingexpr.DefaultPeakSchedule()
	weekly.OffPeakDateRanges = []billingexpr.PeakDateRange{{Start: "2026-10-01"}}
	require.NoError(t, billingexpr.ValidatePeakSchedule(weekly))
	assert.False(t, weekly.IsPeakAt(time.Date(2026, 10, 1, 10, 0, 0, 0, cst)))
	assert.True(t, weekly.IsPeakAt(time.Date(2026, 10, 2, 10, 0, 0, 0, cst)))

	// Overnight date windows also cover the following morning.
	overnightDate := billingexpr.PeakSchedule{
		Timezone: "UTC",
		Periods: []billingexpr.PeakPeriod{{
			DateRanges: []billingexpr.PeakDateRange{{Start: "2026-09-07"}},
			Start:      "22:00",
			End:        "06:00",
		}},
	}
	require.NoError(t, billingexpr.ValidatePeakSchedule(overnightDate))
	assert.True(t, overnightDate.IsPeakAt(time.Date(2026, 9, 7, 23, 0, 0, 0, time.UTC)))
	assert.True(t, overnightDate.IsPeakAt(time.Date(2026, 9, 8, 5, 0, 0, 0, time.UTC)))
	assert.False(t, overnightDate.IsPeakAt(time.Date(2026, 9, 8, 23, 0, 0, 0, time.UTC)))
}

func TestPeakExpressionUsesFrozenContext(t *testing.T) {
	expression := `peak() ? tier("peak", p * 3 + c * 9) : tier("off_peak", p * 1.5 + c * 4.5)`
	schedule := billingexpr.DefaultPeakSchedule()
	peakTime := time.Date(2026, 9, 7, 10, 0, 0, 0, time.FixedZone("CST", 8*3600))
	offPeakTime := time.Date(2026, 9, 7, 12, 0, 0, 0, time.FixedZone("CST", 8*3600))

	cost, trace, err := billingexpr.RunExprWithRequest(expression, billingexpr.TokenParams{P: 1000, C: 100}, billingexpr.RequestInput{
		Now:          peakTime,
		PeakSchedule: &schedule,
	})
	require.NoError(t, err)
	assert.Equal(t, "peak", trace.MatchedTier)
	assert.InDelta(t, 3900.0, cost, 1e-9)

	cost, trace, err = billingexpr.RunExprWithRequest(expression, billingexpr.TokenParams{P: 1000, C: 100}, billingexpr.RequestInput{
		Now:          offPeakTime,
		PeakSchedule: &schedule,
	})
	require.NoError(t, err)
	assert.Equal(t, "off_peak", trace.MatchedTier)
	assert.InDelta(t, 1950.0, cost, 1e-9)

	// Without a schedule peak() is false and no time panic occurs.
	cost, trace, err = billingexpr.RunExprWithRequest(expression, billingexpr.TokenParams{P: 1000, C: 100}, billingexpr.RequestInput{Now: peakTime})
	require.NoError(t, err)
	assert.Equal(t, "off_peak", trace.MatchedTier)
	assert.InDelta(t, 1950.0, cost, 1e-9)

	// Time-dependent request rules are traced like hour().
	ruleExpr := `tier("base", p * 2) * (peak() ? 0.5 : 1)`
	_, trace, err = billingexpr.RunExprWithRequest(ruleExpr, billingexpr.TokenParams{P: 1000}, billingexpr.RequestInput{
		Now:          offPeakTime,
		PeakSchedule: &schedule,
	})
	require.NoError(t, err)
	require.Len(t, trace.RequestRules, 1)
	assert.Equal(t, "peak()", trace.RequestRules[0].Cond)
	assert.False(t, trace.RequestRules[0].Matched)
}
