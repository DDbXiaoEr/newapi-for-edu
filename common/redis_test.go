package common

import (
	"strings"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/go-redis/redis/v8"
)

func TestParseRedisConnStrings(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		want []string
	}{
		{"empty", "", nil},
		{"single", "redis://host:6379", []string{"redis://host:6379"}},
		{"multi", "redis://host1:6379,redis://host2:6379,redis://host3:6379",
			[]string{"redis://host1:6379", "redis://host2:6379", "redis://host3:6379"}},
		{"trims spaces", " redis://a:6379 , redis://b:6379 ,",
			[]string{"redis://a:6379", "redis://b:6379"}},
		{"splits inside password too", "redis://:pa,ss@host:6379",
			[]string{"redis://:pa", "ss@host:6379"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := parseRedisConnStrings(c.raw)
			if len(got) != len(c.want) {
				t.Fatalf("got %v, want %v", got, c.want)
			}
			for i := range got {
				if got[i] != c.want[i] {
					t.Fatalf("got %v, want %v", got, c.want)
				}
			}
		})
	}
}

func TestLooksLikeClusterSeeds(t *testing.T) {
	cases := []struct {
		name  string
		conns []string
		want  bool
	}{
		{"single address", []string{"redis://host:6379"}, false},
		{"shorthand comma list", []string{"redis://host1:6379", "host2:6379"}, false},
		{"password comma stays single node", []string{"redis://:pa,ss@host:6379"}, false},
		{"multi url list", []string{"redis://a:6379", "redis://b:6379", "redis://c:6379"}, true},
		{"rediss multi url list", []string{"rediss://a:6379", "rediss://b:6379"}, true},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := looksLikeClusterSeeds(c.conns); got != c.want {
				t.Fatalf("looksLikeClusterSeeds(%v) = %v, want %v", c.conns, got, c.want)
			}
		})
	}
}

func TestNormalizeSeedURL(t *testing.T) {
	if got := normalizeSeedURL("host:6379"); got != "redis://host:6379" {
		t.Fatalf("bare host prefix = %q", got)
	}
	if got := normalizeSeedURL("redis://host:6379"); got != "redis://host:6379" {
		t.Fatalf("url passthrough = %q", got)
	}
}

func TestBuildClusterOptions(t *testing.T) {
	t.Run("multi seeds share credentials", func(t *testing.T) {
		t.Setenv("REDIS_POOL_SIZE", "128")
		opt, err := buildClusterOptions([]string{
			"redis://:secret@host1:6379", "redis://host2:6379", "host3:6380",
		})
		if err != nil {
			t.Fatalf("buildClusterOptions returned error: %v", err)
		}
		want := []string{"host1:6379", "host2:6379", "host3:6380"}
		if len(opt.Addrs) != len(want) {
			t.Fatalf("addrs = %v, want %v", opt.Addrs, want)
		}
		for i := range want {
			if opt.Addrs[i] != want[i] {
				t.Fatalf("addrs = %v, want %v", opt.Addrs, want)
			}
		}
		if opt.Password != "secret" {
			t.Fatalf("password = %q, want secret", opt.Password)
		}
		if opt.PoolSize != 128 {
			t.Fatalf("pool size = %d, want 128", opt.PoolSize)
		}
	})

	t.Run("rejects non-zero db", func(t *testing.T) {
		_, err := buildClusterOptions([]string{"redis://host:6379/2"})
		if err == nil {
			t.Fatal("expected error for db != 0")
		}
	})

	t.Run("rejects credential mismatch", func(t *testing.T) {
		_, err := buildClusterOptions([]string{
			"redis://:secret@host1:6379", "redis://:other@host2:6379",
		})
		if err == nil {
			t.Fatal("expected error for mismatched credentials")
		}
	})

	t.Run("rejects tls mismatch", func(t *testing.T) {
		_, err := buildClusterOptions([]string{
			"redis://host1:6379", "rediss://host2:6379",
		})
		if err == nil {
			t.Fatal("expected error for mismatched TLS")
		}
	})

	t.Run("tls enabled via first seed", func(t *testing.T) {
		opt, err := buildClusterOptions([]string{"rediss://host1:6379", "rediss://host2:6379"})
		if err != nil {
			t.Fatalf("buildClusterOptions returned error: %v", err)
		}
		if opt.TLSConfig == nil {
			t.Fatal("expected TLS config to be adopted from the first seed")
		}
	})

	t.Run("invalid seed address", func(t *testing.T) {
		_, err := buildClusterOptions([]string{"://bad"})
		if err == nil {
			t.Fatal("expected error for invalid seed address")
		}
	})
}

func TestParseClusterSlotsReply(t *testing.T) {
	t.Run("redis 6 format", func(t *testing.T) {
		reply := []interface{}{
			[]interface{}{int64(0), int64(5460),
				[]interface{}{"127.0.0.1", int64(7000), "node-1"},
				[]interface{}{"127.0.0.2", int64(7003), "node-4"},
			},
			[]interface{}{int64(5461), int64(10922),
				[]interface{}{"127.0.0.1", int64(7001), "node-2"},
			},
		}
		slots, err := parseClusterSlotsReply(reply)
		if err != nil {
			t.Fatalf("parseClusterSlotsReply returned error: %v", err)
		}
		if len(slots) != 2 {
			t.Fatalf("slots = %v, want 2 ranges", slots)
		}
		if slots[0].Start != 0 || slots[0].End != 5460 {
			t.Fatalf("slots[0] = %v", slots[0])
		}
		if len(slots[0].Nodes) != 2 {
			t.Fatalf("slots[0].Nodes = %v, want 2 nodes", slots[0].Nodes)
		}
		if slots[0].Nodes[0].Addr != "127.0.0.1:7000" || slots[0].Nodes[0].ID != "node-1" {
			t.Fatalf("slots[0].Nodes[0] = %v", slots[0].Nodes[0])
		}
		if slots[1].Start != 5461 || slots[1].End != 10922 || slots[1].Nodes[0].Addr != "127.0.0.1:7001" {
			t.Fatalf("slots[1] = %v", slots[1])
		}
	})

	t.Run("redis 7 format with extra node fields", func(t *testing.T) {
		reply := []interface{}{
			[]interface{}{int64(0), int64(16383),
				[]interface{}{"redis-node1", int64(10001), "node-1", []interface{}{}},
				[]interface{}{"redis-node2", int64(10002), "node-2", []interface{}{}},
			},
		}
		slots, err := parseClusterSlotsReply(reply)
		if err != nil {
			t.Fatalf("parseClusterSlotsReply returned error: %v", err)
		}
		if len(slots) != 1 || slots[0].Start != 0 || slots[0].End != 16383 {
			t.Fatalf("slots = %v", slots)
		}
		if len(slots[0].Nodes) != 2 {
			t.Fatalf("nodes = %v, want 2", slots[0].Nodes)
		}
		if slots[0].Nodes[0].Addr != "redis-node1:10001" || slots[0].Nodes[0].ID != "node-1" {
			t.Fatalf("nodes[0] = %v", slots[0].Nodes[0])
		}
		if slots[0].Nodes[1].Addr != "redis-node2:10002" {
			t.Fatalf("nodes[1] = %v", slots[0].Nodes[1])
		}
	})

	t.Run("rejects malformed replies", func(t *testing.T) {
		for name, reply := range map[string]interface{}{
			"non-slice reply":        "unexpected",
			"empty reply":            []interface{}{},
			"short range entry":      []interface{}{[]interface{}{int64(0), int64(100)}},
			"non-slice node entry":   []interface{}{[]interface{}{int64(0), int64(100), "127.0.0.1"}},
			"node without port":      []interface{}{[]interface{}{int64(0), int64(100), []interface{}{"127.0.0.1"}}},
			"non-integer slot start": []interface{}{[]interface{}{"zero", int64(100), []interface{}{"127.0.0.1", int64(7000)}}},
		} {
			if _, err := parseClusterSlotsReply(reply); err == nil {
				t.Fatalf("%s: expected error", name)
			}
		}
	})
}

func TestResolveRedisConnStrings(t *testing.T) {
	t.Run("comma password stays one single-node URL", func(t *testing.T) {
		got := resolveRedisConnStrings("redis://:pa,ss@host:6379", false)
		want := []string{"redis://:pa,ss@host:6379"}
		if len(got) != len(want) || got[0] != want[0] {
			t.Fatalf("got %v, want %v", got, want)
		}
	})

	t.Run("cluster url list survives resolution", func(t *testing.T) {
		raw := "redis://host1:6379,redis://host2:6379"
		got := resolveRedisConnStrings(raw, false)
		want := []string{"redis://host1:6379", "redis://host2:6379"}
		if len(got) != len(want) || got[0] != want[0] || got[1] != want[1] {
			t.Fatalf("got %v, want %v", got, want)
		}
	})

	t.Run("forced cluster keeps the split", func(t *testing.T) {
		got := resolveRedisConnStrings("redis://:pa,ss@host1:6379,host2:6379", true)
		if len(got) != 3 {
			t.Fatalf("got %v, want 3 entries", got)
		}
	})
}

func TestNewRedisClientFromConns(t *testing.T) {
	restore := func() {
		RDB = nil
		RedisEnabled = true
		RedisClusterEnabled = false
		RedisDB = 0
	}

	t.Run("single url stays single node", func(t *testing.T) {
		defer restore()
		client, targets, db, err := newRedisClientFromConns([]string{"redis://127.0.0.1:6379"}, false)
		if err != nil {
			t.Fatalf("newRedisClientFromConns returned error: %v", err)
		}
		if _, ok := client.(*redis.ClusterClient); ok {
			t.Fatal("expected a single-node client")
		}
		if client == nil {
			t.Fatal("expected a client")
		}
		if targets != "127.0.0.1:6379" {
			t.Fatalf("targets = %q", targets)
		}
		if db != 0 {
			t.Fatalf("db = %d, want 0", db)
		}
	})

	t.Run("forced cluster env accepts bare seed address", func(t *testing.T) {
		defer restore()
		client, _, db, err := newRedisClientFromConns([]string{"127.0.0.1:6379"}, true)
		if err != nil {
			t.Fatalf("newRedisClientFromConns returned error: %v", err)
		}
		if _, ok := client.(*redis.ClusterClient); !ok {
			t.Fatal("expected a cluster client")
		}
		if db != 0 {
			t.Fatalf("cluster db = %d, want 0", db)
		}
	})

	t.Run("multi url list selects cluster", func(t *testing.T) {
		defer restore()
		client, targets, _, err := newRedisClientFromConns(
			[]string{"redis://127.0.0.1:7000", "redis://127.0.0.1:7001"}, true)
		if err != nil {
			t.Fatalf("newRedisClientFromConns returned error: %v", err)
		}
		if _, ok := client.(*redis.ClusterClient); !ok {
			t.Fatal("expected a cluster client")
		}
		if targets != "127.0.0.1:7000,127.0.0.1:7001" {
			t.Fatalf("targets = %q", targets)
		}
	})

	t.Run("invalid single url hints cluster mode", func(t *testing.T) {
		defer restore()
		_, _, _, err := newRedisClientFromConns([]string{"127.0.0.1:6379,127.0.0.2:6379"}, false)
		if err == nil {
			t.Fatal("expected error for an unparseable connection string")
		}
		if !strings.Contains(err.Error(), "REDIS_CLUSTER_ENABLED") {
			t.Fatalf("expected cluster hint in error, got: %v", err)
		}
	})

	t.Run("cluster rejects non-zero db", func(t *testing.T) {
		defer restore()
		_, _, _, err := newRedisClientFromConns([]string{"redis://127.0.0.1:6379/2"}, true)
		if err == nil {
			t.Fatal("expected error for db != 0 in cluster mode")
		}
	})
}

func TestInitRedisClientSingleNode(t *testing.T) {
	srv := miniredis.RunT(t)
	oldRDB, oldEnabled, oldCluster, oldDB := RDB, RedisEnabled, RedisClusterEnabled, RedisDB
	t.Cleanup(func() {
		RDB, RedisEnabled, RedisClusterEnabled, RedisDB = oldRDB, oldEnabled, oldCluster, oldDB
	})

	t.Setenv("REDIS_CONN_STRING", "redis://"+srv.Addr())
	t.Setenv("REDIS_CLUSTER_ENABLED", "")
	t.Setenv("SYNC_FREQUENCY", "60")

	if err := InitRedisClient(); err != nil {
		t.Fatalf("InitRedisClient returned error: %v", err)
	}
	if !RedisEnabled {
		t.Fatal("expected redis to be enabled")
	}
	if RedisClusterEnabled {
		t.Fatal("expected single-node mode")
	}
	if RDB == nil {
		t.Fatal("expected RDB to be initialized")
	}
}
