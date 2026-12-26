package billing_setting

import (
	"fmt"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/pkg/billingexpr"
)

// GetPeakSchedule returns a deep copy of the shared peak/off-peak schedule.
func GetPeakSchedule() billingexpr.PeakSchedule {
	return billingSetting.PeakSchedule.Clone()
}

func GetPeakSchedulePointer() *billingexpr.PeakSchedule {
	schedule := GetPeakSchedule()
	return &schedule
}

// GetPeakFallback returns the model's selected price when peak/off-peak
// billing is disabled. Missing or unknown selections use the off-peak price.
func GetPeakFallback(model string) string {
	if selection, ok := billingSetting.PeakFallback[model]; ok && selection == PeakFallbackPeak {
		return PeakFallbackPeak
	}
	return PeakFallbackOffPeak
}

// GetPeakScheduleForModel resolves the master switch. When peak/off-peak
// billing is disabled, the selected fallback price is represented as an
// always-peak or never-peak schedule so the frozen snapshot needs no extra
// per-model state during settlement.
func GetPeakScheduleForModel(model string) billingexpr.PeakSchedule {
	schedule := GetPeakSchedule()
	if schedule.IsEnabled() {
		return schedule
	}
	enabled := true
	schedule.Enabled = &enabled
	if GetPeakFallback(model) == PeakFallbackPeak {
		schedule.Periods = []billingexpr.PeakPeriod{{
			Days:  []int{0, 1, 2, 3, 4, 5, 6},
			Start: "00:00",
			End:   "24:00",
		}}
	} else {
		schedule.Periods = []billingexpr.PeakPeriod{}
	}
	return schedule
}

func GetPeakSchedulePointerForModel(model string) *billingexpr.PeakSchedule {
	schedule := GetPeakScheduleForModel(model)
	return &schedule
}

func GetPeakScheduleJSON() string {
	encoded, err := common.Marshal(GetPeakSchedule())
	if err != nil {
		return "{}"
	}
	return string(encoded)
}

func ValidatePeakScheduleJSON(raw string) error {
	var schedule billingexpr.PeakSchedule
	if err := common.UnmarshalJsonStr(raw, &schedule); err != nil {
		return fmt.Errorf("peak schedule must be a JSON object: %w", err)
	}
	return billingexpr.ValidatePeakSchedule(schedule)
}

func IsPeakAt(now time.Time) bool {
	return billingSetting.PeakSchedule.IsPeakAt(now)
}
