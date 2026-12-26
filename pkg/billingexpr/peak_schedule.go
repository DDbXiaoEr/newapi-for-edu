package billingexpr

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"
)

// PeakDateRange is an inclusive local calendar-date range (YYYY-MM-DD).
// An empty End means the same day as Start.
type PeakDateRange struct {
	Start string `json:"start"`
	End   string `json:"end"`
}

// PeakPeriod is one peak window. Days use Go's weekday numbering
// (0=Sunday, 6=Saturday); DateRanges select local calendar dates instead of
// weekdays. Either selector may be used, and dates in both selectors match.
// Selectors apply to the local start day for windows that cross midnight.
// Start and End are HH:MM, with 24:00 allowed only as an end.
type PeakPeriod struct {
	Days       []int           `json:"days,omitempty"`
	DateRanges []PeakDateRange `json:"date_ranges,omitempty"`
	Start      string          `json:"start"`
	End        string          `json:"end"`
}

// PeakSchedule is the shared administrator-configured peak window used by the
// peak() billing expression function. Times outside every period are off-peak.
// OffPeakDateRanges force matching local dates to off-peak, for example public
// holidays that fall on an otherwise weekly peak weekday.
type PeakSchedule struct {
	// Enabled defaults to true when omitted, preserving schedules saved before
	// the master switch existed.
	Enabled           *bool           `json:"enabled,omitempty"`
	Timezone          string          `json:"timezone"`
	Periods           []PeakPeriod    `json:"periods"`
	OffPeakDateRanges []PeakDateRange `json:"off_peak_date_ranges,omitempty"`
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
		if len(period.Days) == 0 && len(period.DateRanges) == 0 {
			return fmt.Errorf("period %d must select at least one weekday or date", index+1)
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
		for rangeIndex, dateRange := range period.DateRanges {
			if err := validatePeakDateRange(dateRange); err != nil {
				return fmt.Errorf("period %d date range %d: %w", index+1, rangeIndex+1, err)
			}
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
	for index, dateRange := range schedule.OffPeakDateRanges {
		if err := validatePeakDateRange(dateRange); err != nil {
			return fmt.Errorf("off-peak date range %d: %w", index+1, err)
		}
	}
	return nil
}

func validatePeakDateRange(dateRange PeakDateRange) error {
	startText := strings.TrimSpace(dateRange.Start)
	if startText == "" {
		return fmt.Errorf("start date is required")
	}
	start, err := time.Parse("2006-01-02", startText)
	if err != nil {
		return fmt.Errorf("start date %q must use YYYY-MM-DD", dateRange.Start)
	}
	endText := strings.TrimSpace(dateRange.End)
	if endText == "" {
		endText = startText
	}
	end, err := time.Parse("2006-01-02", endText)
	if err != nil {
		return fmt.Errorf("end date %q must use YYYY-MM-DD", dateRange.End)
	}
	if end.Before(start) {
		return fmt.Errorf("end date %q must not be before start date %q", endText, startText)
	}
	return nil
}

func dateInPeakRanges(date string, ranges []PeakDateRange) bool {
	for _, dateRange := range ranges {
		start := strings.TrimSpace(dateRange.Start)
		if start == "" {
			continue
		}
		end := strings.TrimSpace(dateRange.End)
		if end == "" {
			end = start
		}
		if date >= start && date <= end {
			return true
		}
	}
	return false
}

func periodMatchesDate(period PeakPeriod, local time.Time) bool {
	if slices.Contains(period.Days, int(local.Weekday())) {
		return true
	}
	return dateInPeakRanges(local.Format("2006-01-02"), period.DateRanges)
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
	if dateInPeakRanges(local.Format("2006-01-02"), s.OffPeakDateRanges) {
		return false
	}
	minute := local.Hour()*60 + local.Minute()
	previousDay := local.AddDate(0, 0, -1)
	for _, period := range s.Periods {
		if len(period.Days) == 0 && len(period.DateRanges) == 0 {
			continue
		}
		start, startErr := parsePeakClock(period.Start, false)
		end, endErr := parsePeakClock(period.End, true)
		if startErr != nil || endErr != nil || start == end {
			continue
		}
		if start < end {
			if periodMatchesDate(period, local) && minute >= start && minute < end {
				return true
			}
			continue
		}
		if minute >= start && periodMatchesDate(period, local) {
			return true
		}
		if minute < end && periodMatchesDate(period, previousDay) {
			return true
		}
	}
	return false
}

// Clone returns a deep copy safe to freeze into a request snapshot.
func (s PeakSchedule) Clone() PeakSchedule {
	clone := PeakSchedule{
		Timezone:          s.Timezone,
		Periods:           make([]PeakPeriod, len(s.Periods)),
		OffPeakDateRanges: clonePeakDateRanges(s.OffPeakDateRanges),
	}
	if s.Enabled != nil {
		enabled := *s.Enabled
		clone.Enabled = &enabled
	}
	for index, period := range s.Periods {
		clone.Periods[index] = PeakPeriod{
			Days:       append([]int(nil), period.Days...),
			DateRanges: clonePeakDateRanges(period.DateRanges),
			Start:      period.Start,
			End:        period.End,
		}
	}
	return clone
}

func clonePeakDateRanges(ranges []PeakDateRange) []PeakDateRange {
	if ranges == nil {
		return nil
	}
	cloned := make([]PeakDateRange, len(ranges))
	copy(cloned, ranges)
	return cloned
}
