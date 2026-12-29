package console_setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestValidateSetupGuideAPIs(t *testing.T) {
	valid := `[{"id":"chat_completions","enabled":true},{"id":"quota_query","enabled":false},{"id":"models","enabled":true}]`
	require.NoError(t, ValidateConsoleSettings(valid, "SetupGuideAPIs"))

	for name, input := range map[string]string{
		"invalid json":     `{invalid`,
		"missing id":       `[{"enabled":true}]`,
		"unknown id":       `[{"id":"unknown","enabled":true}]`,
		"missing enabled":  `[{"id":"models"}]`,
		"non-bool enabled": `[{"id":"models","enabled":"true"}]`,
		"duplicate id":     `[{"id":"models","enabled":true},{"id":"models","enabled":false}]`,
	} {
		t.Run(name, func(t *testing.T) {
			assert.Error(t, ValidateConsoleSettings(input, "SetupGuideAPIs"))
		})
	}
}

func TestGetSetupGuideAPIsDefaultsToAllExamplesEnabled(t *testing.T) {
	previous := GetConsoleSetting().SetupGuideAPIs
	t.Cleanup(func() { GetConsoleSetting().SetupGuideAPIs = previous })
	GetConsoleSetting().SetupGuideAPIs = ""

	apis := GetSetupGuideAPIs()
	require.Len(t, apis, 3)
	assert.Equal(t, "chat_completions", apis[0]["id"])
	assert.Equal(t, true, apis[0]["enabled"])
	assert.Equal(t, "quota_query", apis[1]["id"])
	assert.Equal(t, "models", apis[2]["id"])
}
