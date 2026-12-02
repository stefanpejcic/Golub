// SPDX-License-Identifier: GPL-3.0-or-later

package httpapi

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

const testEmbedSecret = "embed-secret-0123456789abcdef0123"

func embedReq(method, path string, mod func(*http.Request)) *http.Request {
	r := httptest.NewRequest(method, path, nil)
	r.RemoteAddr = "127.0.0.1:40000"
	r.Header.Set(hdrEmbedSecret, testEmbedSecret)
	r.Header.Set(hdrEmbedEmail, "ana@example.com")
	r.Header.Set(hdrEmbedLogin, "ana@example.com/cpses_an12345678")
	r.Header.Set(hdrEmbedPassword, base64.StdEncoding.EncodeToString([]byte("cpses_an12345678[::cpses::]x")))
	r.Header.Set(hdrEmbedBase, "/cpsess123/3rdparty/golub/index.php")
	r.Header.Set(hdrEmbedOrigin, "https://panel.example.com:2096")
	r.Header.Set(hdrEmbedLogout, "/cpsess123/logout/")
	if mod != nil {
		mod(r)
	}
	return r
}

func newEmbedServer(t *testing.T) http.Handler {
	t.Helper()
	h, _ := newAuthServer(t, func(o *Options) { o.EmbedSecret = testEmbedSecret })
	return h
}

func TestEmbedSession(t *testing.T) {
	h := newEmbedServer(t)
	rec := serve(h, embedReq("GET", "/api/session", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	var v sessionView
	_ = json.Unmarshal(rec.Body.Bytes(), &v)
	if v.Email != "ana@example.com" || !v.Embedded || v.LogoutURL != "/cpsess123/logout/" || v.Mode != "password" {
		t.Fatalf("view %+v", v)
	}
	if strings.Contains(rec.Body.String(), "cpses_") {
		t.Fatal("the login must not reach the browser")
	}
	if c := cookie(rec, SessionCookie); c != nil {
		t.Fatal("embedded requests must not get a session cookie")
	}
}

func TestEmbedSessionCredentials(t *testing.T) {
	a := &authAPI{o: Options{DefaultTheme: "system", DefaultLocale: "en"}}
	var got *http.Request
	embedMiddleware(testEmbedSecret, http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { got = r })).
		ServeHTTP(httptest.NewRecorder(), embedReq("GET", "/api/folders", nil))
	s, ok := a.current(got)
	user, pass := a.imapCreds(s)
	if !ok || user != "ana@example.com/cpses_an12345678" || pass != "cpses_an12345678[::cpses::]x" {
		t.Fatalf("got %q %q %v", user, pass, ok)
	}
}

func TestEmbedRefused(t *testing.T) {
	h := newEmbedServer(t)
	cases := map[string]func(*http.Request){
		"wrong secret":     func(r *http.Request) { r.Header.Set(hdrEmbedSecret, strings.Repeat("x", 34)) },
		"not loopback":     func(r *http.Request) { r.RemoteAddr = "203.0.113.5:40000" },
		"bad email":        func(r *http.Request) { r.Header.Set(hdrEmbedEmail, "ana@example.com*master") },
		"bad base":         func(r *http.Request) { r.Header.Set(hdrEmbedBase, `/x"><script>`) },
		"bad origin":       func(r *http.Request) { r.Header.Set(hdrEmbedOrigin, "javascript:alert(1)") },
		"offsite logout":   func(r *http.Request) { r.Header.Set(hdrEmbedLogout, "https://evil.example/") },
		"no password":      func(r *http.Request) { r.Header.Del(hdrEmbedPassword) },
		"control in login": func(r *http.Request) { r.Header.Set(hdrEmbedLogin, "ana\x01") },
	}
	for name, mod := range cases {
		t.Run(name, func(t *testing.T) {
			if rec := serve(h, embedReq("GET", "/api/session", mod)); rec.Code != http.StatusForbidden && rec.Code != http.StatusBadRequest {
				t.Fatalf("code %d %s", rec.Code, rec.Body)
			}
		})
	}
}

func TestEmbedOffWithoutSecret(t *testing.T) {
	h, _ := newAuthServer(t)
	if rec := serve(h, embedReq("GET", "/api/session", nil)); rec.Code != http.StatusUnauthorized {
		t.Fatalf("embed headers honoured without GOLUB_EMBED_SECRET: %d", rec.Code)
	}
}

func TestEmbedNoEvents(t *testing.T) {
	if rec := serve(newEmbedServer(t), embedReq("GET", "/api/events", nil)); rec.Code != http.StatusNotFound {
		t.Fatalf("code %d", rec.Code)
	}
}

func TestIndexBasePath(t *testing.T) {
	static := fstest.MapFS{"index.html": {Data: []byte(`<html><head><link rel="icon" href="./favicon.svg"><script src="./assets/app.js"></script></head></html>`)}}
	h := embedMiddleware(testEmbedSecret, New(Options{Static: static, EmbedSecret: testEmbedSecret}))

	rec := serve(h, httptest.NewRequest("GET", "/mail/INBOX", nil))
	if b := rec.Body.String(); !strings.Contains(b, `src="/assets/app.js"`) || !strings.Contains(b, `href="/favicon.svg"`) || !strings.Contains(b, `content=""`) {
		t.Fatalf("standalone: %s", b)
	}
	rec = serve(h, embedReq("GET", "/mail/INBOX", nil))
	if b := rec.Body.String(); !strings.Contains(b, `src="/cpsess123/3rdparty/golub/index.php/assets/app.js"`) ||
		!strings.Contains(b, `<meta name="golub-base" content="/cpsess123/3rdparty/golub/index.php">`) {
		t.Fatalf("embedded: %s", b)
	}
}
