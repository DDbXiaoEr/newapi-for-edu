package service

import (
	"crypto/sha256"
	"crypto/tls"
	"encoding/hex"
	"fmt"
	"strings"
	"sync"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/relaykit/dto"
)

// channelTLSConfigCache caches parsed mTLS client key pairs by fingerprint so
// that per-request client lookups do not re-parse PEM material.
var channelTLSConfigCache sync.Map // fingerprint -> *tls.Config

// ChannelTLSFingerprint returns a stable, non-secret identifier for a channel's
// client certificate material. It participates in HTTP client cache keys so
// channels with different certificates never share pooled connections.
func ChannelTLSFingerprint(settings dto.ChannelSettings) string {
	certPEM := strings.TrimSpace(settings.TLSClientCert)
	keyPEM := strings.TrimSpace(settings.TLSClientKey)
	if certPEM == "" && keyPEM == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(certPEM + "\x00" + keyPEM))
	return hex.EncodeToString(sum[:])
}

// BuildChannelTLSConfig builds the upstream TLS configuration for one channel.
//
// It returns nil when the channel keeps default verification and configures no
// client certificate. A self-signed upstream is supported either by enabling
// TLSInsecureSkipVerify or by configuring mTLS material; when mTLS is enabled
// the client certificate and key are presented during the handshake.
func BuildChannelTLSConfig(settings dto.ChannelSettings) (*tls.Config, error) {
	certPEM := strings.TrimSpace(settings.TLSClientCert)
	keyPEM := strings.TrimSpace(settings.TLSClientKey)

	if certPEM == "" && keyPEM == "" {
		if !settings.TLSInsecureSkipVerify {
			return nil, nil
		}
		return common.InsecureTLSConfig.Clone(), nil
	}
	if certPEM == "" || keyPEM == "" {
		return nil, fmt.Errorf("mTLS client certificate and key must be provided together")
	}

	fingerprint := ChannelTLSFingerprint(settings)
	if cached, ok := channelTLSConfigCache.Load(fingerprint); ok {
		config := cached.(*tls.Config).Clone()
		config.InsecureSkipVerify = settings.TLSInsecureSkipVerify
		return config, nil
	}

	pair, err := tls.X509KeyPair([]byte(certPEM), []byte(keyPEM))
	if err != nil {
		return nil, fmt.Errorf("invalid mTLS client certificate or key: %w", err)
	}
	config := &tls.Config{
		Certificates: []tls.Certificate{pair},
		MinVersion:   tls.VersionTLS12,
		// #nosec G402 -- channel-scoped, admin-controlled upstream compatibility option.
		InsecureSkipVerify: settings.TLSInsecureSkipVerify,
	}
	channelTLSConfigCache.Store(fingerprint, config)
	return config.Clone(), nil
}
