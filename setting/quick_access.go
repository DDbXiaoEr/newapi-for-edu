package setting

import (
	"errors"
	"fmt"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

const (
	QuickAccessMethodURLScheme  = "url-scheme"
	QuickAccessMethodConfigFile = "config-file"
)

type QuickAccessClient struct {
	Id       string `json:"id"`
	Name     string `json:"name,omitempty"`
	Enabled  bool   `json:"enabled"`
	Method   string `json:"method"`
	Url      string `json:"url,omitempty"`
	FilePath string `json:"filePath,omitempty"`
	Content  string `json:"content,omitempty"`
}

var quickAccessBuiltinClientIds = []string{"opencode", "claude-code", "codex", "workbuddy"}

var QuickAccessClients = defaultQuickAccessClients()

func defaultQuickAccessClients() []QuickAccessClient {
	clients := make([]QuickAccessClient, 0, len(quickAccessBuiltinClientIds))
	for _, id := range quickAccessBuiltinClientIds {
		clients = append(clients, QuickAccessClient{
			Id:      id,
			Enabled: true,
			Method:  QuickAccessMethodURLScheme,
		})
	}
	return clients
}

func isBuiltinQuickAccessClientId(id string) bool {
	for _, builtinId := range quickAccessBuiltinClientIds {
		if id == builtinId {
			return true
		}
	}
	return false
}

func ValidateQuickAccessClientsJSON(jsonString string) error {
	var clients []QuickAccessClient
	if err := common.UnmarshalJsonStr(jsonString, &clients); err != nil {
		return errors.New("invalid QuickAccessConfig JSON")
	}
	seen := make(map[string]struct{}, len(clients))
	for _, client := range clients {
		if strings.TrimSpace(client.Id) == "" {
			return errors.New("quick access client id is required")
		}
		if _, exists := seen[client.Id]; exists {
			return fmt.Errorf("duplicate quick access client: %s", client.Id)
		}
		seen[client.Id] = struct{}{}
		if client.Method != QuickAccessMethodURLScheme && client.Method != QuickAccessMethodConfigFile {
			return fmt.Errorf("invalid quick access access method: %s", client.Method)
		}
		if isBuiltinQuickAccessClientId(client.Id) {
			continue
		}
		if !strings.HasPrefix(client.Id, "custom:") {
			return fmt.Errorf("unknown quick access client: %s", client.Id)
		}
		if strings.TrimSpace(client.Name) == "" {
			return fmt.Errorf("quick access client name is required: %s", client.Id)
		}
		switch client.Method {
		case QuickAccessMethodURLScheme:
			if strings.TrimSpace(client.Url) == "" {
				return fmt.Errorf("quick access client url is required: %s", client.Id)
			}
		case QuickAccessMethodConfigFile:
			if strings.TrimSpace(client.FilePath) == "" {
				return fmt.Errorf("quick access client file path is required: %s", client.Id)
			}
			if strings.TrimSpace(client.Content) == "" {
				return fmt.Errorf("quick access client file content is required: %s", client.Id)
			}
		}
	}
	return nil
}

func UpdateQuickAccessClientsByJsonString(jsonString string) error {
	if err := ValidateQuickAccessClientsJSON(jsonString); err != nil {
		return err
	}
	var clients []QuickAccessClient
	if err := common.UnmarshalJsonStr(jsonString, &clients); err != nil {
		return err
	}
	QuickAccessClients = clients
	return nil
}

func QuickAccessClients2JsonString() string {
	jsonBytes, err := common.Marshal(QuickAccessClients)
	if err != nil {
		common.SysLog("error marshalling quick access clients: " + err.Error())
		return "[]"
	}
	return string(jsonBytes)
}
