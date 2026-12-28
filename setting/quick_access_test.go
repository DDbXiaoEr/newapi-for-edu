package setting

import "testing"

func TestValidateQuickAccessClientsJSON(t *testing.T) {
	t.Run("accepts valid client configuration", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"opencode","enabled":true,"method":"config-file"},
			{"id":"codex","enabled":false,"method":"url-scheme"}
		]`)
		if err != nil {
			t.Fatalf("expected valid configuration, got %v", err)
		}
	})

	t.Run("rejects unknown client", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[{"id":"unknown","enabled":true,"method":"url-scheme"}]`)
		if err == nil {
			t.Fatal("expected unknown client to be rejected")
		}
	})

	t.Run("rejects invalid method", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[{"id":"opencode","enabled":true,"method":"invalid"}]`)
		if err == nil {
			t.Fatal("expected invalid method to be rejected")
		}
	})

	t.Run("rejects duplicate client", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"opencode","enabled":true,"method":"url-scheme"},
			{"id":"opencode","enabled":false,"method":"config-file"}
		]`)
		if err == nil {
			t.Fatal("expected duplicate client to be rejected")
		}
	})
}

func TestValidateQuickAccessClientsJSONCustomClients(t *testing.T) {
	t.Run("accepts custom url-scheme client", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"custom:cherry","name":"Cherry Studio","enabled":true,"method":"url-scheme","url":"cherrystudio://providers/api-keys?v=1&data={cherryConfig}"}
		]`)
		if err != nil {
			t.Fatalf("expected custom url-scheme client to be valid, got %v", err)
		}
	})

	t.Run("accepts custom config-file client", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"custom:demo","name":"Demo","enabled":true,"method":"config-file","filePath":"~/.demo/config.json","content":"{\"apiKey\":\"{key}\"}"}
		]`)
		if err != nil {
			t.Fatalf("expected custom config-file client to be valid, got %v", err)
		}
	})

	t.Run("rejects unknown non-custom client id", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"unknown","name":"Unknown","enabled":true,"method":"url-scheme","url":"demo://open"}
		]`)
		if err == nil {
			t.Fatal("expected unknown non-custom client id to be rejected")
		}
	})

	t.Run("rejects custom url-scheme client without url", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"custom:demo","name":"Demo","enabled":true,"method":"url-scheme"}
		]`)
		if err == nil {
			t.Fatal("expected missing url to be rejected")
		}
	})

	t.Run("rejects custom config-file client without file path", func(t *testing.T) {
		err := ValidateQuickAccessClientsJSON(`[
			{"id":"custom:demo","name":"Demo","enabled":true,"method":"config-file","content":"{}"}
		]`)
		if err == nil {
			t.Fatal("expected missing file path to be rejected")
		}
	})
}

func TestDefaultQuickAccessClients(t *testing.T) {
	clients := defaultQuickAccessClients()
	if len(clients) != 4 {
		t.Fatalf("expected 4 default clients, got %d", len(clients))
	}
	for _, client := range clients {
		if !client.Enabled {
			t.Fatalf("expected client %s to be enabled by default", client.Id)
		}
		if client.Method != QuickAccessMethodURLScheme {
			t.Fatalf("expected client %s to default to url-scheme, got %s", client.Id, client.Method)
		}
	}
}
