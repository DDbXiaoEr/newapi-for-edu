package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

var (
	backendMu    sync.Mutex
	backendReady bool
)

// ensureBackend lazily connects to the database and loads the application's
// option/pricing state. Keeping initialization lazy means the MCP handshake
// still succeeds even when the database is temporarily unavailable, and the
// AI receives a normal tool error instead of a broken stdio session.
func ensureBackend() error {
	backendMu.Lock()
	defer backendMu.Unlock()
	if backendReady {
		return nil
	}
	if err := initBackend(); err != nil {
		return err
	}
	backendReady = true
	return nil
}

func initBackend() error {
	// Redirect the os.Stdout variable while loading application packages so any
	// writer that captures it still points at stderr. The MCP server writes to
	// its own saved handle, so real protocol output is unaffected.
	realStdout := os.Stdout
	os.Stdout = os.Stderr
	defer func() {
		os.Stdout = realStdout
		keepLogsOffStdout()
	}()
	loadDotEnvFiles()
	keepLogsOffStdout()

	dsn := strings.TrimSpace(os.Getenv("SQL_DSN"))
	if dsn == "" {
		return errors.New("SQL_DSN is not configured; set it in the environment or in the project's .env file")
	}

	db, dbType, err := openDatabase(dsn)
	if err != nil {
		return fmt.Errorf("connect database: %w", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		return fmt.Errorf("get database handle: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		_ = sqlDB.Close()
		return fmt.Errorf("ping database: %w", err)
	}
	sqlDB.SetMaxIdleConns(2)
	sqlDB.SetMaxOpenConns(4)

	common.SetMainDatabaseType(dbType)
	common.SetLogDatabaseType(dbType)
	model.DB = db
	model.LOG_DB = db
	model.InitColumnNames()

	ratio_setting.InitRatioSettings()
	// InitOptionMap reads the persisted options and hydrates ratio maps,
	// QuotaPerUnit, SelfUseModeEnabled and the other settings pricing depends on.
	model.InitOptionMap()
	keepLogsOffStdout()
	return nil
}

func openDatabase(dsn string) (*gorm.DB, common.DatabaseType, error) {
	config := &gorm.Config{Logger: gormlogger.Default.LogMode(gormlogger.Silent)}
	if strings.HasPrefix(dsn, "postgres://") || strings.HasPrefix(dsn, "postgresql://") {
		db, err := gorm.Open(postgres.New(postgres.Config{
			DSN:                  dsn,
			PreferSimpleProtocol: true,
		}), config)
		return db, common.DatabaseTypePostgreSQL, err
	}
	if !strings.Contains(dsn, "parseTime") {
		if strings.Contains(dsn, "?") {
			dsn += "&parseTime=true"
		} else {
			dsn += "?parseTime=true"
		}
	}
	db, err := gorm.Open(mysql.Open(dsn), config)
	return db, common.DatabaseTypeMySQL, err
}

func loadDotEnvFiles() {
	if explicit := strings.TrimSpace(os.Getenv("NEWAPI_ENV_FILE")); explicit != "" {
		if err := godotenv.Load(explicit); err == nil {
			log.Printf("[newapi-mcp] loaded env file %s", explicit)
		}
		return
	}
	var candidates []string
	if cwd, err := os.Getwd(); err == nil {
		dir := cwd
		for i := 0; i < 5; i++ {
			candidates = append(candidates, filepath.Join(dir, ".env"))
			parent := filepath.Dir(dir)
			if parent == dir {
				break
			}
			dir = parent
		}
	}
	if exe, err := os.Executable(); err == nil {
		candidates = append(candidates, filepath.Join(filepath.Dir(exe), ".env"))
	}
	for _, candidate := range candidates {
		if _, err := os.Stat(candidate); err != nil {
			continue
		}
		if err := godotenv.Load(candidate); err == nil {
			log.Printf("[newapi-mcp] loaded env file %s", candidate)
		}
		return
	}
}

// keepLogsOffStdout keeps stdout reserved for JSON-RPC messages. The main
// application configures Gin writers which also write to stdout; a stdio MCP
// server must never emit anything else on stdout.
func keepLogsOffStdout() {
	log.SetOutput(os.Stderr)
	gin.DefaultWriter = os.Stderr
	gin.DefaultErrorWriter = os.Stderr
}
