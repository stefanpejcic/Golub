// SPDX-License-Identifier: GPL-3.0-or-later

package auth

import (
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"
)

const ssoSecret = "0123456789abcdef0123456789abcdef"

func TestSSOVerify(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	v := NewSSOVerifier(ssoSecret)
	v.now = func() time.Time { return now }

	tok := SignSSO(ssoSecret, SSOClaims{Email: "alice@golub.test", Expires: now.Add(30 * time.Second).Unix(), Nonce: "nonce-0123456789", Lang: "sr-Latn", Theme: "dark"})
	c, err := v.Verify(tok)
	if err != nil {
		t.Fatal(err)
	}
	if c.Email != "alice@golub.test" || c.Lang != "sr-Latn" || c.Theme != "dark" {
		t.Errorf("claims = %+v", c)
	}
	if _, err := v.Verify(tok); !errors.Is(err, ErrSSOReplay) {
		t.Errorf("replay err = %v", err)
	}
}

func TestSSOOptionalFields(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	v := NewSSOVerifier(ssoSecret)
	v.now = func() time.Time { return now }
	tok := SignSSO(ssoSecret, SSOClaims{Email: "bob@golub.test", Expires: now.Add(10 * time.Second).Unix(), Nonce: "nonce-abcdefghijk"})
	c, err := v.Verify(tok)
	if err != nil {
		t.Fatal(err)
	}
	if c.Lang != "" || c.Theme != "" {
		t.Errorf("claims = %+v", c)
	}
}

func TestSSORejects(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	ok := SSOClaims{Email: "alice@golub.test", Expires: now.Add(30 * time.Second).Unix(), Nonce: "nonce-0123456789"}
	mod := func(f func(*SSOClaims)) SSOClaims { c := ok; f(&c); return c }

	cases := map[string]string{
		"wrong secret":    SignSSO(strings.Repeat("x", 32), ok),
		"expired":         SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Expires = now.Add(-time.Second).Unix() })),
		"ttl too long":    SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Expires = now.Add(10 * time.Minute).Unix() })),
		"short nonce":     SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Nonce = "abc" })),
		"bad email":       SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Email = "not-an-email" })),
		"master in email": SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Email = "alice@golub.test*admin" })),
		"bad lang":        SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Lang = "xx" })),
		"bad theme":       SignSSO(ssoSecret, mod(func(c *SSOClaims) { c.Theme = "pink" })),
		"no dot":          "abc",
		"bad base64":      "!!!.???",
		"empty":           "",
	}
	for name, tok := range cases {
		t.Run(name, func(t *testing.T) {
			v := NewSSOVerifier(ssoSecret)
			v.now = func() time.Time { return now }
			if _, err := v.Verify(tok); err == nil {
				t.Fatal("expected error")
			}
		})
	}
}

func TestSSONonceSweep(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	v := NewSSOVerifier(ssoSecret)
	v.now = func() time.Time { return now }
	for i := 0; i < 5; i++ {
		tok := SignSSO(ssoSecret, SSOClaims{Email: "a@b.c", Expires: now.Add(5 * time.Second).Unix(), Nonce: "nonce-sweep-" + string(rune('a'+i)) + "xxxx"})
		if _, err := v.Verify(tok); err != nil {
			t.Fatal(err)
		}
	}
	now = now.Add(2 * time.Minute)
	tok := SignSSO(ssoSecret, SSOClaims{Email: "a@b.c", Expires: now.Add(5 * time.Second).Unix(), Nonce: "nonce-after-sweep"})
	if _, err := v.Verify(tok); err != nil {
		t.Fatal(err)
	}
	if n := v.seenCount(); n != 1 {
		t.Errorf("seen = %d, want 1 after sweep", n)
	}
}

func TestSSOCredentials(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	v := NewSSOVerifier(ssoSecret)
	v.now = func() time.Time { return now }
	in := SSOClaims{Email: "ana@example.com", Expires: now.Add(30 * time.Second).Unix(), Nonce: "nonce-credentials-1",
		Login: "ana@example.com/cpses_an12345678", Password: "cpses_an12345678[::cpses::]p|a\x00ss"}
	tok := SignSSO(ssoSecret, in)
	if strings.Contains(tok, "cpses") {
		t.Fatal("credentials must not be readable in the token")
	}
	payload, _ := base64.RawURLEncoding.DecodeString(strings.Split(tok, ".")[0])
	if strings.Contains(string(payload), "cpses") || strings.Count(string(payload), "|") != 5 {
		t.Fatalf("payload %q", payload)
	}
	out, err := v.Verify(tok)
	if err != nil {
		t.Fatal(err)
	}
	if out.Login != in.Login || out.Password != in.Password {
		t.Fatalf("got %q %q", out.Login, out.Password)
	}
}

func TestSSOCredentialsRejects(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	base := SSOClaims{Email: "ana@example.com", Expires: now.Add(30 * time.Second).Unix(), Nonce: "nonce-credentials-2", Login: "ana", Password: "pw"}
	good := SignSSO(ssoSecret, base)
	payload, _ := base64.RawURLEncoding.DecodeString(strings.Split(good, ".")[0])
	fields := strings.Split(string(payload), "|")
	resign := func(p string) string {
		return base64.RawURLEncoding.EncodeToString([]byte(p)) + "." + base64.RawURLEncoding.EncodeToString(mac(ssoSecret, p))
	}
	other := base
	other.Email = "eve@example.com"
	otherFields := strings.Split(func() string {
		b, _ := base64.RawURLEncoding.DecodeString(strings.Split(SignSSO(ssoSecret, other), ".")[0])
		return string(b)
	}(), "|")
	cases := map[string]string{
		// A correctly signed token whose credentials were sealed for another address must not open.
		"credentials moved to another email": resign(strings.Join(append(otherFields[:5:5], fields[5]), "|")),
		"credentials not base64":             resign(strings.Join(append(fields[:5:5], "!!!"), "|")),
		"credentials too short":              resign(strings.Join(append(fields[:5:5], "AAAA"), "|")),
		"control character in login":         SignSSO(ssoSecret, func() SSOClaims { c := base; c.Login = "ana\r\nA1 LOGOUT"; return c }()),
		"too many fields":                    resign(string(payload) + "|x"),
	}
	for name, tok := range cases {
		t.Run(name, func(t *testing.T) {
			v := NewSSOVerifier(ssoSecret)
			v.now = func() time.Time { return now }
			if _, err := v.Verify(tok); !errors.Is(err, ErrSSOInvalid) {
				t.Fatalf("got %v", err)
			}
		})
	}
	// Sealed with a different secret, then signed with the right one: the HMAC passes, decryption must not.
	foreign := SignSSO(strings.Repeat("y", 32), base)
	fp, _ := base64.RawURLEncoding.DecodeString(strings.Split(foreign, ".")[0])
	v := NewSSOVerifier(ssoSecret)
	v.now = func() time.Time { return now }
	if _, err := v.Verify(resign(string(fp))); !errors.Is(err, ErrSSOInvalid) {
		t.Fatalf("foreign key: %v", err)
	}
}
