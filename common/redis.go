package common

import (
	"context"
	"errors"
	"fmt"
	"os"
	"reflect"
	"strconv"
	"strings"
	"time"

	"github.com/go-redis/redis/v8"
	"gorm.io/gorm"
)

var RDB redis.UniversalClient
var RedisEnabled = true

// RedisClusterEnabled reports whether RDB talks to a Redis Cluster
// (redis.NewClusterClient) instead of a single-node server.
var RedisClusterEnabled = false

// RedisDB is the logical database index parsed from REDIS_CONN_STRING.
// Redis Cluster does not support SELECT, so cluster mode always uses 0.
var RedisDB = 0

// RedisDBOf returns the logical database index the client was configured
// with. Only single-node servers support SELECT; cluster clients always use
// database 0. Callers that need to namespace keys by database (e.g. pub/sub
// topics) should use this instead of type-asserting the client.
func RedisDBOf(client redis.UniversalClient) int {
	switch c := client.(type) {
	case *redis.Client:
		return c.Options().DB
	case *redis.ClusterClient:
		return 0
	default:
		return RedisDB
	}
}

func RedisKeyCacheSeconds() int {
	return SyncFrequency
}

// InitRedisClient This function is called after init()
func InitRedisClient() (err error) {
	if os.Getenv("REDIS_CONN_STRING") == "" {
		RedisEnabled = false
		SysLog("REDIS_CONN_STRING not set, Redis is not enabled")
		return nil
	}
	if os.Getenv("SYNC_FREQUENCY") == "" {
		SysLog("SYNC_FREQUENCY not set, use default value 60")
		SyncFrequency = 60
	}
	SysLog("Redis is enabled")

	forced := GetEnvOrDefaultBool("REDIS_CLUSTER_ENABLED", false)
	conns := resolveRedisConnStrings(os.Getenv("REDIS_CONN_STRING"), forced)
	if len(conns) == 0 {
		FatalLog("REDIS_CONN_STRING is set but contains no usable address")
	}
	// REDIS_CLUSTER_ENABLED forces cluster mode; a seed list of multiple
	// redis:// URLs enables it automatically.
	clusterMode := forced || looksLikeClusterSeeds(conns)

	var targets string
	RDB, targets, RedisDB, err = newRedisClientFromConns(conns, clusterMode)
	if err != nil {
		FatalLog("failed to initialize Redis client: " + err.Error())
	}
	if clusterMode {
		RedisClusterEnabled = true
		SysLog(fmt.Sprintf("Redis cluster mode enabled with seed address(es): %s", targets))
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err = RDB.Ping(ctx).Result()
	if err != nil {
		FatalLog("Redis ping test failed: " + err.Error())
	}
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis connected to %s", targets))
		SysLog(fmt.Sprintf("Redis database: %d", RedisDB))
	}
	return err
}

// newRedisClientFromConns builds the Redis client for the given connection
// strings. clusterMode selects redis.NewClusterClient, whose seed list
// discovers the remaining cluster nodes by itself; single-node mode uses only
// the first entry. targets describes the addresses for logging, db the
// selected logical database (always 0 in cluster mode).
func newRedisClientFromConns(conns []string, clusterMode bool) (client redis.UniversalClient, targets string, db int, err error) {
	if clusterMode {
		clusterOpt, buildErr := buildClusterOptions(conns)
		if buildErr != nil {
			return nil, "", 0, buildErr
		}
		return redis.NewClusterClient(clusterOpt), strings.Join(clusterOpt.Addrs, ","), 0, nil
	}
	opt, parseErr := redis.ParseURL(conns[0])
	if parseErr != nil {
		hint := ""
		if strings.Contains(conns[0], ",") {
			hint = "; if this is a cluster seed list, set REDIS_CLUSTER_ENABLED=true"
		}
		return nil, "", 0, fmt.Errorf("failed to parse Redis connection string: %s%s", parseErr.Error(), hint)
	}
	opt.PoolSize = GetEnvOrDefault("REDIS_POOL_SIZE", 10)
	return redis.NewClient(opt), opt.Addr, opt.DB, nil
}

// parseRedisConnStrings splits REDIS_CONN_STRING into individual connection
// URLs. Multiple comma-separated entries are treated as cluster seeds.
func parseRedisConnStrings(raw string) []string {
	parts := strings.Split(raw, ",")
	conns := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part != "" {
			conns = append(conns, part)
		}
	}
	return conns
}

// resolveRedisConnStrings picks the effective connection entries. A single
// URL that merely contains a comma (e.g. inside credentials) parses as one
// address and wins over the split, so comma-passwords keep working in
// single-node mode.
func resolveRedisConnStrings(raw string, forcedCluster bool) []string {
	conns := parseRedisConnStrings(raw)
	if !forcedCluster && len(conns) > 1 && !looksLikeClusterSeeds(conns) {
		if _, err := redis.ParseURL(raw); err == nil {
			return []string{raw}
		}
	}
	return conns
}

// looksLikeClusterSeeds reports whether every entry is a URL, which is the
// accepted shape of a multi-address cluster seed list. A single address, or a
// single URL that merely contains a comma (e.g. inside a password), stays in
// single-node mode.
func looksLikeClusterSeeds(conns []string) bool {
	if len(conns) < 2 {
		return false
	}
	for _, conn := range conns {
		if !strings.Contains(conn, "://") {
			return false
		}
	}
	return true
}

// normalizeSeedURL prefixes bare host:port entries so they parse as URLs.
func normalizeSeedURL(conn string) string {
	if strings.Contains(conn, "://") {
		return conn
	}
	return "redis://" + conn
}

// buildClusterOptions converts one or more redis:// URLs into cluster options.
// Credentials and TLS come from the first seed; the cluster discovers the
// remaining nodes by itself, so a single seed address is enough.
func buildClusterOptions(conns []string) (*redis.ClusterOptions, error) {
	opt := &redis.ClusterOptions{
		PoolSize: GetEnvOrDefault("REDIS_POOL_SIZE", 10),
	}
	for i, conn := range conns {
		parsed, err := redis.ParseURL(normalizeSeedURL(conn))
		if err != nil {
			return nil, fmt.Errorf("invalid cluster seed address %q: %w", conn, err)
		}
		if parsed.Addr == "" {
			return nil, fmt.Errorf("cluster seed address %q has no host", conn)
		}
		if parsed.DB != 0 {
			return nil, fmt.Errorf("redis cluster does not support SELECT, but %q requests db %d; drop the db number from REDIS_CONN_STRING", conn, parsed.DB)
		}
		if i == 0 {
			opt.Username = parsed.Username
			opt.Password = parsed.Password
			opt.TLSConfig = parsed.TLSConfig
			opt.Addrs = append(opt.Addrs, parsed.Addr)
			continue
		}
		if (parsed.Username != "" && parsed.Username != opt.Username) ||
			(parsed.Password != "" && parsed.Password != opt.Password) {
			return nil, fmt.Errorf("seed address %q uses different credentials than %q; cluster auth must be uniform", conn, conns[0])
		}
		if parsed.TLSConfig != nil && opt.TLSConfig == nil {
			return nil, fmt.Errorf("seed address %q requires TLS but %q does not; cluster TLS must be uniform", conn, conns[0])
		}
		opt.Addrs = append(opt.Addrs, parsed.Addr)
	}
	// go-redis v8's built-in CLUSTER SLOTS parser only understands the Redis 6
	// reply format; Redis 7 appends an extra element to every node entry, which
	// makes it fail with "got 4 elements in cluster info address, expected 2 or
	// 3". Override the parser so both formats work.
	opt.ClusterSlots = newClusterSlotsHook(opt)
	return opt, nil
}

// newClusterSlotsHook returns a go-redis ClusterSlots hook that fetches the
// cluster topology with a raw CLUSTER SLOTS command against the seed
// addresses. Each call tries the seeds in order with a short-lived
// connection, so an unreachable seed does not block topology discovery.
// Credentials and TLS are inherited from the cluster options.
func newClusterSlotsHook(opt *redis.ClusterOptions) func(ctx context.Context) ([]redis.ClusterSlot, error) {
	return func(ctx context.Context) ([]redis.ClusterSlot, error) {
		var firstErr error
		for _, addr := range opt.Addrs {
			client := redis.NewClient(&redis.Options{
				Addr:        addr,
				Username:    opt.Username,
				Password:    opt.Password,
				TLSConfig:   opt.TLSConfig,
				DialTimeout: 3 * time.Second,
				MaxRetries:  -1,
			})
			reply, err := client.Do(ctx, "CLUSTER", "SLOTS").Result()
			_ = client.Close()
			if err != nil {
				if firstErr == nil {
					firstErr = err
				}
				continue
			}
			slots, err := parseClusterSlotsReply(reply)
			if err != nil {
				if firstErr == nil {
					firstErr = err
				}
				continue
			}
			return slots, nil
		}
		if firstErr == nil {
			firstErr = errors.New("no cluster seed address is reachable")
		}
		return nil, firstErr
	}
}

// parseClusterSlotsReply parses the reply of CLUSTER SLOTS into go-redis slot
// ranges. The built-in go-redis v8 parser only understands the Redis 6 node
// format ([ip, port, id]); Redis 7 appends an extra element to every node
// entry, so this parser accepts node entries with two or more fields and
// ignores any extras.
func parseClusterSlotsReply(reply interface{}) ([]redis.ClusterSlot, error) {
	ranges, ok := reply.([]interface{})
	if !ok {
		return nil, fmt.Errorf("unexpected CLUSTER SLOTS reply type: %T", reply)
	}
	slots := make([]redis.ClusterSlot, 0, len(ranges))
	for _, rangeEntry := range ranges {
		items, ok := rangeEntry.([]interface{})
		if !ok || len(items) < 3 {
			return nil, fmt.Errorf("unexpected CLUSTER SLOTS range entry: %v", rangeEntry)
		}
		start, err := replyAsInt(items[0])
		if err != nil {
			return nil, fmt.Errorf("invalid CLUSTER SLOTS start %v: %w", items[0], err)
		}
		end, err := replyAsInt(items[1])
		if err != nil {
			return nil, fmt.Errorf("invalid CLUSTER SLOTS end %v: %w", items[1], err)
		}
		nodes := make([]redis.ClusterNode, 0, len(items)-2)
		for _, nodeEntry := range items[2:] {
			fields, ok := nodeEntry.([]interface{})
			if !ok || len(fields) < 2 {
				return nil, fmt.Errorf("unexpected CLUSTER SLOTS node entry: %v", nodeEntry)
			}
			ip, _ := fields[0].(string)
			port, err := replyAsInt(fields[1])
			if err != nil {
				return nil, fmt.Errorf("invalid CLUSTER SLOTS port %v: %w", fields[1], err)
			}
			node := redis.ClusterNode{Addr: fmt.Sprintf("%s:%d", ip, port)}
			if len(fields) > 2 {
				node.ID, _ = fields[2].(string)
			}
			nodes = append(nodes, node)
		}
		slots = append(slots, redis.ClusterSlot{Start: start, End: end, Nodes: nodes})
	}
	if len(slots) == 0 {
		return nil, errors.New("CLUSTER SLOTS reply contains no slot ranges")
	}
	return slots, nil
}

// replyAsInt converts a RESP integer reply (or its string form) to an int.
func replyAsInt(value interface{}) (int, error) {
	switch v := value.(type) {
	case int64:
		return int(v), nil
	case string:
		return strconv.Atoi(v)
	default:
		return 0, fmt.Errorf("unexpected type %T", value)
	}
}

func ParseRedisOption() *redis.Options {
	opt, err := redis.ParseURL(os.Getenv("REDIS_CONN_STRING"))
	if err != nil {
		FatalLog("failed to parse Redis connection string: " + err.Error())
	}
	return opt
}

func RedisSet(key string, value string, expiration time.Duration) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis SET: key=%s, value=%s, expiration=%v", key, value, expiration))
	}
	ctx := context.Background()
	return RDB.Set(ctx, key, value, expiration).Err()
}

func RedisGet(key string) (string, error) {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis GET: key=%s", key))
	}
	ctx := context.Background()
	val, err := RDB.Get(ctx, key).Result()
	return val, err
}

//func RedisExpire(key string, expiration time.Duration) error {
//	ctx := context.Background()
//	return RDB.Expire(ctx, key, expiration).Err()
//}
//
//func RedisGetEx(key string, expiration time.Duration) (string, error) {
//	ctx := context.Background()
//	return RDB.GetSet(ctx, key, expiration).Result()
//}

func RedisDel(key string) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis DEL: key=%s", key))
	}
	ctx := context.Background()
	return RDB.Del(ctx, key).Err()
}

func RedisDelKey(key string) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis DEL Key: key=%s", key))
	}
	ctx := context.Background()
	return RDB.Del(ctx, key).Err()
}

func RedisHSetObj(key string, obj any, expiration time.Duration) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis HSET: key=%s, obj=%+v, expiration=%v", key, obj, expiration))
	}
	ctx := context.Background()

	data := make(map[string]any)

	// 使用反射遍历结构体字段
	v := reflect.ValueOf(obj).Elem()
	t := v.Type()
	for i := 0; i < v.NumField(); i++ {
		field := t.Field(i)
		value := v.Field(i)

		// Skip DeletedAt field
		if field.Type.String() == "gorm.DeletedAt" {
			continue
		}

		// 处理指针类型
		if value.Kind() == reflect.Pointer {
			if value.IsNil() {
				data[field.Name] = ""
				continue
			}
			value = value.Elem()
		}

		// 处理布尔类型
		if value.Kind() == reflect.Bool {
			data[field.Name] = strconv.FormatBool(value.Bool())
			continue
		}

		// 其他类型直接转换为字符串
		data[field.Name] = fmt.Sprintf("%v", value.Interface())
	}

	txn := RDB.TxPipeline()
	txn.HSet(ctx, key, data)

	// 只有在 expiration 大于 0 时才设置过期时间
	if expiration > 0 {
		txn.Expire(ctx, key, expiration)
	}

	_, err := txn.Exec(ctx)
	if err != nil {
		return fmt.Errorf("failed to execute transaction: %w", err)
	}
	return nil
}

func RedisHGetObj(key string, obj any) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis HGETALL: key=%s", key))
	}
	ctx := context.Background()

	result, err := RDB.HGetAll(ctx, key).Result()
	if err != nil {
		return fmt.Errorf("failed to load hash from Redis: %w", err)
	}

	if len(result) == 0 {
		return fmt.Errorf("key %s not found in Redis", key)
	}

	// Handle both pointer and non-pointer values
	val := reflect.ValueOf(obj)
	if val.Kind() != reflect.Pointer {
		return fmt.Errorf("obj must be a pointer to a struct, got %T", obj)
	}

	v := val.Elem()
	if v.Kind() != reflect.Struct {
		return fmt.Errorf("obj must be a pointer to a struct, got pointer to %T", v.Interface())
	}

	t := v.Type()
	for i := 0; i < v.NumField(); i++ {
		field := t.Field(i)
		fieldName := field.Name
		if value, ok := result[fieldName]; ok {
			fieldValue := v.Field(i)

			// Handle pointer types
			if fieldValue.Kind() == reflect.Pointer {
				if value == "" {
					continue
				}
				if fieldValue.IsNil() {
					fieldValue.Set(reflect.New(fieldValue.Type().Elem()))
				}
				fieldValue = fieldValue.Elem()
			}

			// Enhanced type handling for Token struct
			switch fieldValue.Kind() {
			case reflect.String:
				fieldValue.SetString(value)
			case reflect.Int, reflect.Int64:
				intValue, err := strconv.ParseInt(value, 10, 64)
				if err != nil {
					return fmt.Errorf("failed to parse int field %s: %w", fieldName, err)
				}
				fieldValue.SetInt(intValue)
			case reflect.Bool:
				boolValue, err := strconv.ParseBool(value)
				if err != nil {
					return fmt.Errorf("failed to parse bool field %s: %w", fieldName, err)
				}
				fieldValue.SetBool(boolValue)
			case reflect.Struct:
				// Special handling for gorm.DeletedAt
				if fieldValue.Type().String() == "gorm.DeletedAt" {
					if value != "" {
						timeValue, err := time.Parse(time.RFC3339, value)
						if err != nil {
							return fmt.Errorf("failed to parse DeletedAt field %s: %w", fieldName, err)
						}
						fieldValue.Set(reflect.ValueOf(gorm.DeletedAt{Time: timeValue, Valid: true}))
					}
				}
			default:
				return fmt.Errorf("unsupported field type: %s for field %s", fieldValue.Kind(), fieldName)
			}
		}
	}

	return nil
}

// RedisIncr Add this function to handle atomic increments
func RedisIncr(key string, delta int64) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis INCR: key=%s, delta=%d", key, delta))
	}
	// 检查键的剩余生存时间
	ttlCmd := RDB.TTL(context.Background(), key)
	ttl, err := ttlCmd.Result()
	if err != nil && !errors.Is(err, redis.Nil) {
		return fmt.Errorf("failed to get TTL: %w", err)
	}

	// 只有在 key 存在且有 TTL 时才需要特殊处理
	if ttl > 0 {
		ctx := context.Background()
		// 开始一个Redis事务
		txn := RDB.TxPipeline()

		// 减少余额
		decrCmd := txn.IncrBy(ctx, key, delta)
		if err := decrCmd.Err(); err != nil {
			return err // 如果减少失败，则直接返回错误
		}

		// 重新设置过期时间，使用原来的过期时间
		txn.Expire(ctx, key, ttl)

		// 执行事务
		_, err = txn.Exec(ctx)
		return err
	}
	return nil
}

func RedisHIncrBy(key, field string, delta int64) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis HINCRBY: key=%s, field=%s, delta=%d", key, field, delta))
	}
	ttlCmd := RDB.TTL(context.Background(), key)
	ttl, err := ttlCmd.Result()
	if err != nil && !errors.Is(err, redis.Nil) {
		return fmt.Errorf("failed to get TTL: %w", err)
	}

	if ttl > 0 {
		ctx := context.Background()
		txn := RDB.TxPipeline()

		incrCmd := txn.HIncrBy(ctx, key, field, delta)
		if err := incrCmd.Err(); err != nil {
			return err
		}

		txn.Expire(ctx, key, ttl)

		_, err = txn.Exec(ctx)
		return err
	}
	return nil
}

func RedisHSetField(key, field string, value any) error {
	if DebugEnabled {
		SysLog(fmt.Sprintf("Redis HSET field: key=%s, field=%s, value=%v", key, field, value))
	}
	ttlCmd := RDB.TTL(context.Background(), key)
	ttl, err := ttlCmd.Result()
	if err != nil && !errors.Is(err, redis.Nil) {
		return fmt.Errorf("failed to get TTL: %w", err)
	}

	if ttl > 0 {
		ctx := context.Background()
		txn := RDB.TxPipeline()

		hsetCmd := txn.HSet(ctx, key, field, value)
		if err := hsetCmd.Err(); err != nil {
			return err
		}

		txn.Expire(ctx, key, ttl)

		_, err = txn.Exec(ctx)
		return err
	}
	return nil
}
