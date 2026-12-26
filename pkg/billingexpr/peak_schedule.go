package billingexpr

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"
)

// PeakPeriod is one weekly peak window. Days use Go's weekday numbering
// (0=Sunday, 6=Saturday) and apply to the local start day for windows that
// cross midnight. Start and End are HH:MM, with 24:00 allowed only as an end.
type PeakPeriod struct {
	Days  []int  `json:"days"`
	Start string `json:"start"`
	End   string `json:"end"`
}

// PeakSchedule is the shared administrator-configured peak window used by the
// peak() billing expression function. Times outside every period are off-peak.
type PeakSchedule struct {
	// Enabled defaults to true when omitted, preserving schedules saved before
	// the master switch existed.
	Enabled  *bool        `json:"enabled,omitempty"`
	Timezone string       `json:"timezone"`
	Periods  []PeakPeriod `json:"periods"`
}

func (s PeakSchedule) IsEnabled() bool {
	return s.Enabled == nil || *s.Enabled
}

// DefaultPeakSchedule mirrors DeepSeek's published peak windows so a newly
// installed site can use peak() immediately and administrators can edit it.
func DefaultPeakSchedule() PeakSchedule {
	enabled := true
	weekdays := []int{1, 2, 3, 4, 5}
	return PeakSchedule{
		Enabled:  &enabled,
		Timezone: "Asia/Shanghai",
		Periods: []PeakPeriod{
			{Days: append([]int(nil), weekdays...), Start: "09:00", End: "12:00"},
			{Days: append([]int(nil), weekdays...), Start: "14:00", End: "18:00"},
		},
	}
}

func parsePeakClock(value string, allowEndOfDay bool) (int, error) {
	value = strings.TrimSpace(value)
	if value == "24:00" {
		if allowEndOfDay {
			return 24 * 60, nil
		}
		return 0, fmt.Errorf("start time must be before 24:00")
	}
	parts := strings.Split(value, ":")
	if len(parts) != 2 || len(parts[0]) == 0 || len(parts[1]) != 2 {
		return 0, fmt.Errorf("time %q must use HH:MM", value)
	}
	hour, err := strconv.Atoi(parts[0])
	if err != nil {
		return 0, fmt.Errorf("time %q must use HH:MM", value)
	}
	minute, err := strconv.Atoi(parts[1])
	if err != nil || hour < 0 || hour > 23 || minute < 0 || minute > 59 {
		return 0, fmt.Errorf("time %q is out of range", value)
	}
	return hour*60 + minute, nil
}

// ValidatePeakSchedule checks the stored JSON shape before it becomes live.
func ValidatePeakSchedule(schedule PeakSchedule) error {
	timezone := strings.TrimSpace(schedule.Timezone)
	if timezone == "Local" {
		return fmt.Errorf("timezone must be an IANA name, not Local")
	}
	if timezone != "" {
		if _, err := time.LoadLocation(timezone); err != nil {
			return fmt.Errorf("invalid timezone %q", schedule.Timezone)
		}
	}
	for index, period := range schedule.Periods {
		if len(period.Days) == 0 {
			return fmt.Errorf("period %d must select at least one weekday", index+1)
		}
		seen := make(map[int]bool, len(period.Days))
		for _, day := range period.Days {
			if day < 0 || day > 6 {
				return fmt.Errorf("period %d weekday %d must be between 0 and 6", index+1, day)
			}
			if seen[day] {
				return fmt.Errorf("period %d repeats weekday %d", index+1, day)
			}
			seen[day] = true
		}
		start, err := parsePeakClock(period.Start, false)
		if err != nil {
			return fmt.Errorf("period %d: %w", index+1, err)
		}
		end, err := parsePeakClock(period.End, true)
		if err != nil {
			return fmt.Errorf("period %d: %w", index+1, err)
		}
		if start == end {
			return fmt.Errorf("period %d: start and end must differ; use 00:00-24:00 for all day", index+1)
		}
	}
	return nil
}

// IsPeakAt reports whether now falls inside any configured peak window.
func (s PeakSchedule) IsPeakAt(now time.Time) bool {
	if !s.IsEnabled() || len(s.Periods) == 0 {
		return false
	}
	loc := time.UTC
	timezone := strings.TrimSpace(s.Timezone)
	if timezone != "" && timezone != "Local" {
		if loaded, err := time.LoadLocation(timezone); err == nil {
			loc = loaded
		}
	}
	local := now.In(loc)
	minute := local.Hour()*60 + local.Minute()
	weekday := int(local.Weekday())
	for _, period := range s.Periods {
		if len(period.Days) == 0 {
			continue
		}
		start, startErr := parsePeakClock(period.Start, false)
		end, endErr := parsePeakClock(period.End, true)
		if startErr != nil || endErr != nil || start == end {
			continue
		}
		if start < end {
			if slices.Contains(period.Days, weekday) && minute >= start && minute < end {
				return true
			}
			continue
		}
		if minute >= start && slices.Contains(period.Days, weekday) {
			return true
		}
		if minute < end && slices.Contains(period.Days, (weekday+6)%7) {
			return true
		}
	}
	return false
}

// Clone returns a deep copy safe to freeze into a request snapshot.
func (s PeakSchedule) Clone() PeakSchedule {
	clone := PeakSchedule{
		Timezone: s.Timezone,
		Periods:  make([]PeakPeriod, len(s.Periods)),
	}
	if s.Enabled != nil {
		enabled := *s.Enabled
		clone.Enabled = &enabled
	}
	for index, period := range s.Periods {
		clone.Periods[index] = PeakPeriod{
			Days:  append([]int(nil), period.Days...),
			Start: period.Start,
			End:   period.End,
		}
	}
	return clone
}
