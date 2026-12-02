// SPDX-License-Identifier: GPL-3.0-or-later

package auth

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net/mail"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/stefanpejcic/golub/internal/config"
)

// SSO token limits.
const (
	SSOMaxTTL   = 60 * time.Second
	ssoSkew     = 5 * time.Second
	minNonceLen = 16
)

// SSO verification errors.
var (
	ErrSSOInvalid = errors.New("auth: invalid sso token")
	ErrSSOExpired = errors.New("auth: sso token expired")
	ErrSSOReplay  = errors.New("auth: sso token already used")
)

// SSOClaims is the signed payload: email|exp|nonce|lang|theme, optionally followed by |credentials (AES-GCM sealed login and password).
type SSOClaims struct {
	Email   string
	Expires int64
	Nonce   string
	Lang    string
	Theme   string

	// Login and Password sign in directly instead of through the master user; an empty Login means Email.
	Login    string
	Password string
}

func (c SSOClaims) payload() string {
	return strings.Join([]string{c.Email, strconv.FormatInt(c.Expires, 10), c.Nonce, c.Lang, c.Theme}, "|")
}

// Credential limits: a login is an address or a panel's session name, a password any panel token.
const (
	maxLogin    = 320
	maxPassword = 1024
)

func credentialsKey(secret string) []byte {
	key, err := hkdf.Key(sha256.New, []byte(secret), nil, "golub sso credentials", 32)
	if err != nil {
		panic(err) // only for lengths HKDF cannot produce
	}
	return key
}

func credentialsAEAD(secret string) cipher.AEAD {
	block, err := aes.NewCipher(credentialsKey(secret))
	if err != nil {
		panic(err)
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		panic(err)
	}
	return aead
}

// sealCredentials encrypts login NUL password; base64url(iv || ciphertext || tag).
func sealCredentials(aead cipher.AEAD, payload, login, password string) string {
	iv := make([]byte, aead.NonceSize())
	_, _ = rand.Read(iv)
	sealed := aead.Seal(iv, iv, []byte(login+"\x00"+password), []byte(payload))
	return base64.RawURLEncoding.EncodeToString(sealed)
}

func openCredentials(aead cipher.AEAD, payload, field string) (login, password string, err error) {
	raw, err := base64.RawURLEncoding.DecodeString(field)
	if err != nil || len(raw) < aead.NonceSize()+aead.Overhead() {
		return "", "", fmt.Errorf("%w: credentials", ErrSSOInvalid)
	}
	plain, err := aead.Open(nil, raw[:aead.NonceSize()], raw[aead.NonceSize():], []byte(payload))
	if err != nil {
		return "", "", fmt.Errorf("%w: credentials", ErrSSOInvalid)
	}
	login, password, ok := strings.Cut(string(plain), "\x00")
	if !ok {
		return "", "", fmt.Errorf("%w: credentials", ErrSSOInvalid)
	}
	return login, password, nil
}

func mac(secret, payload string) []byte {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(payload))
	return m.Sum(nil)
}

// SignSSO builds a token the way a host app is expected to.
func SignSSO(secret string, c SSOClaims) string {
	p := c.payload()
	if c.Password != "" {
		p += "|" + sealCredentials(credentialsAEAD(secret), p, c.Login, c.Password)
	}
	return base64.RawURLEncoding.EncodeToString([]byte(p)) + "." + base64.RawURLEncoding.EncodeToString(mac(secret, p))
}

// SSOVerifier checks tokens and remembers nonces until they expire.
type SSOVerifier struct {
	secret string
	aead   cipher.AEAD
	now    func() time.Time

	mu   sync.Mutex
	seen map[string]int64
}

// NewSSOVerifier returns a verifier for tokens signed with secret.
func NewSSOVerifier(secret string) *SSOVerifier {
	return &SSOVerifier{secret: secret, aead: credentialsAEAD(secret), now: time.Now, seen: map[string]int64{}}
}

// Verify validates signature, expiry and fields, and consumes the nonce.
func (v *SSOVerifier) Verify(token string) (SSOClaims, error) {
	var c SSOClaims
	p64, m64, ok := strings.Cut(token, ".")
	if !ok {
		return c, ErrSSOInvalid
	}
	payload, err1 := base64.RawURLEncoding.DecodeString(p64)
	sig, err2 := base64.RawURLEncoding.DecodeString(m64)
	if err1 != nil || err2 != nil || !hmac.Equal(sig, mac(v.secret, string(payload))) {
		return c, ErrSSOInvalid
	}
	parts := strings.Split(string(payload), "|")
	if len(parts) != 5 && len(parts) != 6 {
		return c, ErrSSOInvalid
	}
	exp, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil {
		return c, ErrSSOInvalid
	}
	c = SSOClaims{Email: parts[0], Expires: exp, Nonce: parts[2], Lang: parts[3], Theme: parts[4]}
	if len(parts) == 6 {
		if c.Login, c.Password, err = openCredentials(v.aead, strings.Join(parts[:5], "|"), parts[5]); err != nil {
			return SSOClaims{}, err
		}
	}
	if err := validateClaims(c); err != nil {
		return SSOClaims{}, err
	}

	now := v.now()
	expAt := time.Unix(exp, 0)
	if !now.Before(expAt) {
		return SSOClaims{}, ErrSSOExpired
	}
	if expAt.Sub(now) > SSOMaxTTL+ssoSkew {
		return SSOClaims{}, fmt.Errorf("%w: ttl longer than %s", ErrSSOInvalid, SSOMaxTTL)
	}

	v.mu.Lock()
	defer v.mu.Unlock()
	for n, e := range v.seen {
		if now.Unix() >= e {
			delete(v.seen, n)
		}
	}
	if _, used := v.seen[c.Nonce]; used {
		return SSOClaims{}, ErrSSOReplay
	}
	v.seen[c.Nonce] = exp
	return c, nil
}

func (v *SSOVerifier) seenCount() int {
	v.mu.Lock()
	defer v.mu.Unlock()
	return len(v.seen)
}

func validateClaims(c SSOClaims) error {
	if !ValidEmail(c.Email) {
		return fmt.Errorf("%w: email", ErrSSOInvalid)
	}
	if len(c.Nonce) < minNonceLen {
		return fmt.Errorf("%w: nonce", ErrSSOInvalid)
	}
	if c.Lang != "" && !slices.Contains(config.Locales, c.Lang) {
		return fmt.Errorf("%w: lang", ErrSSOInvalid)
	}
	if c.Theme != "" && !slices.Contains(config.Themes, c.Theme) {
		return fmt.Errorf("%w: theme", ErrSSOInvalid)
	}
	if c.Password == "" && c.Login != "" || len(c.Password) > maxPassword || !ValidLogin(c.Login) {
		return fmt.Errorf("%w: credentials", ErrSSOInvalid)
	}
	return nil
}

// ValidLogin accepts panel IMAP logins like user@example.com/cpses_ab12cd34ef, but no control characters.
func ValidLogin(s string) bool {
	return len(s) <= maxLogin && !strings.ContainsFunc(s, func(r rune) bool { return r < 0x20 || r == 0x7f })
}

// ValidEmail accepts a bare address and rejects anything Dovecot could read as a master login.
func ValidEmail(s string) bool {
	if s == "" || len(s) > 254 || strings.ContainsAny(s, "*|\"<> \t\r\n") {
		return false
	}
	a, err := mail.ParseAddress(s)
	return err == nil && a.Address == s && strings.Contains(s, "@")
}
