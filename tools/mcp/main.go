package main

import (
	"log"
	"os"

	"github.com/gin-gonic/gin"
)

func main() {
	// Reserve stdout for JSON-RPC framing. All diagnostics go to stderr.
	stdout := os.Stdout
	os.Stdout = os.Stderr
	gin.DefaultWriter = os.Stderr
	gin.DefaultErrorWriter = os.Stderr
	log.SetOutput(os.Stderr)
	os.Stdout = stdout

	srv := newServer(os.Stdin, stdout)
	if err := srv.run(); err != nil {
		log.Printf("[newapi-mcp] server exited with error: %v", err)
		os.Exit(1)
	}
}
