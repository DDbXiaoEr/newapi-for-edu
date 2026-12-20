package ratio_setting

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"
	"github.com/QuantumNous/new-api/types"
)

var defaultGroupRatio = map[string]float64{
	"default": 1,
	"vip":     1,
	"svip":    1,
}

var groupRatioMap = types.NewRWMap[string, float64]()

var defaultGroupGroupRatio = map[string]map[string]float64{
	"vip": {
		"edit_this": 0.9,
	},
}

var groupGroupRatioMap = types.NewRWMap[string, map[string]float64]()

var defaultGroupSpecialUsableGroup = map[string]map[string]string{}

var defaultGroupMaxUserTokens = map[string]int{}

var defaultGroupMonthlyQuota = map[string]int{}

type GroupRatioSetting struct {
	GroupRatio              *types.RWMap[string, float64]            `json:"group_ratio"`
	GroupGroupRatio         *types.RWMap[string, map[string]float64] `json:"group_group_ratio"`
	GroupSpecialUsableGroup *types.RWMap[string, map[string]string]  `json:"group_special_usable_group"`
	GroupMaxUserTokens      *types.RWMap[string, int]                `json:"group_max_user_tokens"`
	GroupMonthlyQuota       *types.RWMap[string, int]                `json:"group_monthly_quota"`
}

var groupRatioSetting GroupRatioSetting

func init() {
	groupSpecialUsableGroup := types.NewRWMap[string, map[string]string]()
	groupSpecialUsableGroup.AddAll(defaultGroupSpecialUsableGroup)

	groupMaxUserTokens := types.NewRWMap[string, int]()
	groupMaxUserTokens.AddAll(defaultGroupMaxUserTokens)

	groupMonthlyQuota := types.NewRWMap[string, int]()
	groupMonthlyQuota.AddAll(defaultGroupMonthlyQuota)

	groupRatioMap.AddAll(defaultGroupRatio)
	groupGroupRatioMap.AddAll(defaultGroupGroupRatio)

	groupRatioSetting = GroupRatioSetting{
		GroupSpecialUsableGroup: groupSpecialUsableGroup,
		GroupMaxUserTokens:      groupMaxUserTokens,
		GroupMonthlyQuota:       groupMonthlyQuota,
		GroupRatio:              groupRatioMap,
		GroupGroupRatio:         groupGroupRatioMap,
	}

	config.GlobalConfig.Register("group_ratio_setting", &groupRatioSetting)
}

func GetGroupRatioSetting() *GroupRatioSetting {
	if groupRatioSetting.GroupSpecialUsableGroup == nil {
		groupRatioSetting.GroupSpecialUsableGroup = types.NewRWMap[string, map[string]string]()
		groupRatioSetting.GroupSpecialUsableGroup.AddAll(defaultGroupSpecialUsableGroup)
	}
	if groupRatioSetting.GroupMaxUserTokens == nil {
		groupRatioSetting.GroupMaxUserTokens = types.NewRWMap[string, int]()
		groupRatioSetting.GroupMaxUserTokens.AddAll(defaultGroupMaxUserTokens)
	}
	if groupRatioSetting.GroupMonthlyQuota == nil {
		groupRatioSetting.GroupMonthlyQuota = types.NewRWMap[string, int]()
		groupRatioSetting.GroupMonthlyQuota.AddAll(defaultGroupMonthlyQuota)
	}
	return &groupRatioSetting
}

func GetGroupRatioCopy() map[string]float64 {
	return groupRatioMap.ReadAll()
}

func ContainsGroupRatio(name string) bool {
	_, ok := groupRatioMap.Get(name)
	return ok
}

func GroupRatio2JSONString() string {
	return groupRatioMap.MarshalJSONString()
}

func UpdateGroupRatioByJSONString(jsonStr string) error {
	return types.LoadFromJsonString(groupRatioMap, jsonStr)
}

func GetGroupRatio(name string) float64 {
	ratio, ok := groupRatioMap.Get(name)
	if !ok {
		common.SysLog("group ratio not found: " + name)
		return 1
	}
	return ratio
}

func GetGroupGroupRatio(userGroup, usingGroup string) (float64, bool) {
	gp, ok := groupGroupRatioMap.Get(userGroup)
	if !ok {
		return -1, false
	}
	ratio, ok := gp[usingGroup]
	if !ok {
		return -1, false
	}
	return ratio, true
}

func GroupGroupRatio2JSONString() string {
	return groupGroupRatioMap.MarshalJSONString()
}

func UpdateGroupGroupRatioByJSONString(jsonStr string) error {
	return types.LoadFromJsonString(groupGroupRatioMap, jsonStr)
}

func CheckGroupRatio(jsonStr string) error {
	checkGroupRatio := make(map[string]float64)
	err := json.Unmarshal([]byte(jsonStr), &checkGroupRatio)
	if err != nil {
		return err
	}
	for name, ratio := range checkGroupRatio {
		if ratio < 0 {
			return errors.New("group ratio must be not less than 0: " + name)
		}
	}
	return nil
}

func GetGroupMaxUserTokens(group string) int {
	if group == "" {
		return 0
	}
	maxTokens, ok := GetGroupRatioSetting().GroupMaxUserTokens.Get(group)
	if !ok || maxTokens < 0 {
		return 0
	}
	return maxTokens
}

func GroupMaxUserTokens2JSONString() string {
	return GetGroupRatioSetting().GroupMaxUserTokens.MarshalJSONString()
}

func UpdateGroupMaxUserTokensByJSONString(jsonStr string) error {
	if err := ValidateGroupMaxUserTokensJSONString(jsonStr); err != nil {
		return err
	}
	return types.LoadFromJsonString(GetGroupRatioSetting().GroupMaxUserTokens, jsonStr)
}

func ValidateGroupMaxUserTokensJSONString(jsonStr string) error {
	checkMap := make(map[string]int)
	if err := common.Unmarshal([]byte(jsonStr), &checkMap); err != nil {
		return fmt.Errorf("group_max_user_tokens must be a JSON object mapping group names to non-negative integers: %w", err)
	}
	for name, maxTokens := range checkMap {
		if maxTokens < 0 {
			return fmt.Errorf("group max user tokens must be not less than 0: %s", name)
		}
	}
	return nil
}

func GetGroupMonthlyQuota(group string) int {
	if group == "" {
		return 0
	}
	quota, ok := GetGroupRatioSetting().GroupMonthlyQuota.Get(group)
	if !ok || quota < 0 {
		return 0
	}
	return quota
}

func GetGroupMonthlyQuotaCopy() map[string]int {
	return GetGroupRatioSetting().GroupMonthlyQuota.ReadAll()
}

func GroupMonthlyQuota2JSONString() string {
	return GetGroupRatioSetting().GroupMonthlyQuota.MarshalJSONString()
}

func UpdateGroupMonthlyQuotaByJSONString(jsonStr string) error {
	if err := ValidateGroupMonthlyQuotaJSONString(jsonStr); err != nil {
		return err
	}
	return types.LoadFromJsonString(GetGroupRatioSetting().GroupMonthlyQuota, jsonStr)
}

func ValidateGroupMonthlyQuotaJSONString(jsonStr string) error {
	checkMap := make(map[string]int)
	if err := common.Unmarshal([]byte(jsonStr), &checkMap); err != nil {
		return fmt.Errorf("group_monthly_quota must be a JSON object mapping group names to non-negative integer quotas: %w", err)
	}
	if checkMap == nil {
		return fmt.Errorf("group_monthly_quota must be a JSON object mapping group names to non-negative integer quotas")
	}
	for name, quota := range checkMap {
		if quota < 0 {
			return fmt.Errorf("group monthly quota must be not less than 0: %s", name)
		}
		if quota > common.MaxWalletQuota {
			return fmt.Errorf("group monthly quota exceeds maximum wallet quota: %s", name)
		}
	}
	return nil
}
