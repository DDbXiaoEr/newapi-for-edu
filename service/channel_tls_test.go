package service

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type testCertAuthority struct {
	cert *x509.Certificate
	key  *ecdsa.PrivateKey
	pool *x509.CertPool
}

func newTestCertAuthority(t *testing.T) *testCertAuthority {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	template := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "new-api test CA"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(time.Hour),
		KeyUsage:              x509.KeyUsageCertSign | x509.KeyUsageDigitalSignature,
		BasicConstraintsValid: true,
		IsCA:                  true,
	}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	require.NoError(t, err)
	cert, err := x509.ParseCertificate(der)
	require.NoError(t, err)
	pool := x509.NewCertPool()
	pool.AddCert(cert)
	return &testCertAuthority{cert: cert, key: key, pool: pool}
}

func (ca *testCertAuthority) issue(t *testing.T, commonName string, usage x509.ExtKeyUsage) (string, string) {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	template := &x509.Certificate{
		SerialNumber: big.NewInt(time.Now().UnixNano()),
		Subject:      pkix.Name{CommonName: commonName},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(time.Hour),
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{usage},
	}
	if usage == x509.ExtKeyUsageServerAuth {
		template.IPAddresses = []net.IP{net.ParseIP("127.0.0.1"), net.IPv6loopback}
		template.DNSNames = []string{"localhost"}
	}
	der, err := x509.CreateCertificate(rand.Reader, template, ca.cert, &key.PublicKey, ca.key)
	require.NoError(t, err)
	keyDER, err := x509.MarshalECPrivateKey(key)
	require.NoError(t, err)
	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der})
	keyPEM := pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: keyDER})
	return string(certPEM), string(keyPEM)
}

func startMTLSServer(t *testing.T, ca *testCertAuthority) (*httptest.Server, <-chan string) {
	t.Helper()
	serverCertPEM, serverKeyPEM := ca.issue(t, "upstream.test", x509.ExtKeyUsageServerAuth)
	serverCert, err := tls.X509KeyPair([]byte(serverCertPEM), []byte(serverKeyPEM))
	require.NoError(t, err)

	clientNames := make(chan string, 4)
	server := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.TLS != nil && len(r.TLS.PeerCertificates) > 0 {
			select {
			case clientNames <- r.TLS.PeerCertificates[0].Subject.CommonName:
			default:
			}
		}
		w.WriteHeader(http.StatusOK)
	}))
	server.TLS = &tls.Config{
		Certificates: []tls.Certificate{serverCert},
		ClientAuth:   tls.RequireAndVerifyClientCert,
		ClientCAs:    ca.pool,
		MinVersion:   tls.VersionTLS12,
	}
	server.StartTLS()
	t.Cleanup(server.Close)
	return server, clientNames
}

func TestBuildChannelTLSConfig(t *testing.T) {
	config, err := BuildChannelTLSConfig(dto.ChannelSettings{})
	require.NoError(t, err)
	assert.Nil(t, config, "default channels must keep the standard verifying config")

	config, err = BuildChannelTLSConfig(dto.ChannelSettings{TLSInsecureSkipVerify: true})
	require.NoError(t, err)
	require.NotNil(t, config)
	assert.True(t, config.InsecureSkipVerify)

	_, err = BuildChannelTLSConfig(dto.ChannelSettings{TLSClientCert: "cert-only"})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "together")

	_, err = BuildChannelTLSConfig(dto.ChannelSettings{TLSClientCert: "not-pem", TLSClientKey: "not-pem"})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "invalid mTLS client certificate")

	ca := newTestCertAuthority(t)
	certPEM, keyPEM := ca.issue(t, "client.test", x509.ExtKeyUsageClientAuth)
	config, err = BuildChannelTLSConfig(dto.ChannelSettings{
		TLSClientCert:         certPEM,
		TLSClientKey:          keyPEM,
		TLSInsecureSkipVerify: true,
	})
	require.NoError(t, err)
	require.NotNil(t, config)
	assert.Len(t, config.Certificates, 1)
	assert.True(t, config.InsecureSkipVerify)
}

func TestChannelMTLSClientCertificateIsPresented(t *testing.T) {
	initDefaultHTTPClientFixture(t)
	ca := newTestCertAuthority(t)
	server, clientNames := startMTLSServer(t, ca)
	certPEM, keyPEM := ca.issue(t, "new-api-client", x509.ExtKeyUsageClientAuth)

	settings := dto.ChannelSettings{
		TLSClientCert:         certPEM,
		TLSClientKey:          keyPEM,
		TLSInsecureSkipVerify: true,
	}
	client, err := GetHttpClientWithProxySettings("", settings)
	require.NoError(t, err)
	resp, err := client.Get(server.URL)
	require.NoError(t, err)
	drainClose(t, resp)
	select {
	case name := <-clientNames:
		assert.Equal(t, "new-api-client", name, "upstream must see the configured client certificate")
	default:
		t.Fatal("upstream did not receive a client certificate")
	}
}

func TestChannelMTLSRejectsMissingOrUnknownClientCertificate(t *testing.T) {
	initDefaultHTTPClientFixture(t)
	ca := newTestCertAuthority(t)
	server, _ := startMTLSServer(t, ca)

	withoutCert, err := GetHttpClientWithProxySettings("", dto.ChannelSettings{TLSInsecureSkipVerify: true})
	require.NoError(t, err)
	_, err = withoutCert.Get(server.URL)
	require.Error(t, err, "an mTLS upstream must reject clients without a certificate")

	otherCA := newTestCertAuthority(t)
	otherCertPEM, otherKeyPEM := otherCA.issue(t, "other-client", x509.ExtKeyUsageClientAuth)
	unknown, err := GetHttpClientWithProxySettings("", dto.ChannelSettings{
		TLSClientCert:         otherCertPEM,
		TLSClientKey:          otherKeyPEM,
		TLSInsecureSkipVerify: true,
	})
	require.NoError(t, err)
	_, err = unknown.Get(server.URL)
	require.Error(t, err, "an mTLS upstream must reject certificates from an unknown CA")
}

func TestChannelTLSFingerprintSeparatesClientCache(t *testing.T) {
	initDefaultHTTPClientFixture(t)
	ca := newTestCertAuthority(t)
	certA, keyA := ca.issue(t, "client-a", x509.ExtKeyUsageClientAuth)
	certB, keyB := ca.issue(t, "client-b", x509.ExtKeyUsageClientAuth)

	clientA, err := GetHttpClientWithProxySettings("", dto.ChannelSettings{TLSClientCert: certA, TLSClientKey: keyA, TLSInsecureSkipVerify: true})
	require.NoError(t, err)
	againA, err := GetHttpClientWithProxySettings("", dto.ChannelSettings{TLSClientCert: certA, TLSClientKey: keyA, TLSInsecureSkipVerify: true})
	require.NoError(t, err)
	clientB, err := GetHttpClientWithProxySettings("", dto.ChannelSettings{TLSClientCert: certB, TLSClientKey: keyB, TLSInsecureSkipVerify: true})
	require.NoError(t, err)

	assert.Same(t, clientA, againA, "identical certificate material must reuse the cached client")
	assert.NotSame(t, clientA, clientB, "different certificates must not share a client")
}
