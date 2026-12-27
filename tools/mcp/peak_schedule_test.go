package main

import (
	"testing"

	"github.com/QuantumNous/new-api/pkg/billingexpr"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func boolPtr(value bool) *bool { return &value }

func TestApplyPeakScheduleUpdatePartialPreservesExistingFields(t *testing.T) {
	current := billingexpr.DefaultPeakSchedule()
	timezone := "UTC"
	enabled := false
	next, err := applyPeakScheduleUpdate(current, peakScheduleUpdate{
		Enabled:  boolPtr(enabled),
		Timezone: &timezone,
	})
	require.NoError(t, err)
	assert.False(t, next.IsEnabled())
	assert.Equal(t, "UTC", next.Timezone)
	assert.Len(t, next.Periods, 2)
	assert.True(t, current.IsEnabled(), "current schedule must not be mutated")
	assert.Equal(t, "Asia/Shanghai", current.Timezone)
}

func TestApplyPeakScheduleUpdateReplacesAndClearsLists(t *testing.T) {
	current := billingexpr.DefaultPeakSchedule()
	periods := []billingexpr.PeakPeriod{
		{Days: []int{6}, Start: "22:00", End: "02:00"},
	}
	dateRanges := []billingexpr.PeakDateRange{
		{Start: "2026-10-01", End: "2026-10-07"},
	}
	next, err := applyPeakScheduleUpdate(current, peakScheduleUpdate{
		Periods:           &periods,
		OffPeakDateRanges: &dateRanges,
	})
	require.NoError(t, err)
	require.Len(t, next.Periods, 1)
	assert.Equal(t, "22:00", next.Periods[0].Start)
	require.Len(t, next.OffPeakDateRanges, 1)
	assert.Equal(t, "2026-10-07", next.OffPeakDateRanges[0].End)

	emptyPeriods := []billingexpr.PeakPeriod{}
	emptyRanges := []billingexpr.PeakDateRange{}
	cleared, err := applyPeakScheduleUpdate(next, peakScheduleUpdate{
		Periods:           &emptyPeriods,
		OffPeakDateRanges: &emptyRanges,
	})
	require.NoError(t, err)
	assert.Empty(t, cleared.Periods)
	assert.Empty(t, cleared.OffPeakDateRanges)
}

func TestApplyPeakScheduleUpdateResetAndValidation(t *testing.T) {
	current := billingexpr.DefaultPeakSchedule()
	timezone := "UTC"
	_, err := applyPeakScheduleUpdate(current, peakScheduleUpdate{
		Reset:    true,
		Timezone: &timezone,
	})
	require.Error(t, err)

	reset, err := applyPeakScheduleUpdate(current, peakScheduleUpdate{Reset: true})
	require.NoError(t, err)
	assert.Equal(t, "Asia/Shanghai", reset.Timezone)
	assert.Len(t, reset.Periods, 2)

	_, err = applyPeakScheduleUpdate(current, peakScheduleUpdate{})
	require.Error(t, err)

	invalidTimezone := "Mars/Olympus"
	_, err = applyPeakScheduleUpdate(current, peakScheduleUpdate{Timezone: &invalidTimezone})
	require.Error(t, err)

	sameStartEnd := []billingexpr.PeakPeriod{
		{Days: []int{1}, Start: "10:00", End: "10:00"},
	}
	_, err = applyPeakScheduleUpdate(current, peakScheduleUpdate{Periods: &sameStartEnd})
	require.Error(t, err)

	noSelectors := []billingexpr.PeakPeriod{
		{Start: "09:00", End: "10:00"},
	}
	_, err = applyPeakScheduleUpdate(current, peakScheduleUpdate{Periods: &noSelectors})
	require.Error(t, err)
}
