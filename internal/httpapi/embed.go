// SPDX-License-Identifier: GPL-3.0-or-later

package httpapi

import (
	"context"
	"crypto/subtle"
	"encoding/base64"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/stefanpejcic/golub/internal/auth"
)

// Embedded mode: a panel proxies each request over loopback with the secret and the user's mail login, so its session is Golub's.
const (
	hdrEmbedSecret   = "X-Golub-Embed-Secret" //nolint:gosec // a header name, not a credential
	hdrEmbedEmail    = "X-Golub-Embed-Email"
	hdrEmbedLogin    = "X-Golub-Embed-Login"
	hdrEmbedPassword = "X-Golub-Embed-Password" //nolint:gosec // a header name; the value is base64 so any password survives a header
	hdrEmbedBase     = "X-Golub-Embed-Base"     // path Golub is served under, like /cpsess1/3rdparty/golub/index.php
	hdrEmbedOrigin   = "X-Golub-Embed-Origin"   // the panel's scheme://host[:port]
	hdrEmbedLogout   = "X-Golub-Embed-Logout"   // where signing out leads
)

type embedInfo struct {
	base, origin, logout string
	session              auth.Session
}

type embedKey struct{}

func embedFrom(r *http.Request) *embedInfo {
	e, _ := r.Context().Value(embedKey{}).(*embedInfo)
	return e
}

// basePath is the path prefix for links Golub writes into pages: "" unless embedded.
func basePath(r *http.Request) string {
	if e := embedFrom(r); e != nil {
		return e.base
	}
	return ""
}

var (
	embedBaseRe   = regexp.MustCompile(`^(/[A-Za-z0-9._~-]+)+$`)
	embedOriginRe = regexp.MustCompile(`^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$`)
)

// embedMiddleware admits panel requests only from loopback with the secret; others pass through to normal sign-in.
func embedMiddleware(secret string, next http.Handler) http.Handler {
	if secret == "" {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got := r.Header.Get(hdrEmbedSecret)
		if got == "" {
			next.ServeHTTP(w, r)
			return
		}
		peer, ok := peerAddr(r)
		if !ok || !peer.IsLoopback() || subtle.ConstantTimeCompare([]byte(got), []byte(secret)) != 1 {
			slog.Warn("embedded request refused", "ip", r.RemoteAddr)
			writeError(w, http.StatusForbidden, "auth.required")
			return
		}
		e, ok := parseEmbed(r)
		if !ok {
			writeError(w, http.StatusBadRequest, "request.invalid")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), embedKey{}, e)))
	})
}

func parseEmbed(r *http.Request) (*embedInfo, bool) {
	email := r.Header.Get(hdrEmbedEmail)
	login := r.Header.Get(hdrEmbedLogin)
	pass, err := base64.StdEncoding.DecodeString(r.Header.Get(hdrEmbedPassword))
	base := strings.TrimSuffix(r.Header.Get(hdrEmbedBase), "/")
	origin := r.Header.Get(hdrEmbedOrigin)
	logout := r.Header.Get(hdrEmbedLogout)
	if err != nil || len(pass) == 0 || len(pass) > 1024 || !auth.ValidEmail(email) || !auth.ValidLogin(login) ||
		!embedBaseRe.MatchString(base) || !embedOriginRe.MatchString(origin) {
		return nil, false
	}
	if u, err := url.Parse(logout); err != nil || logout != "" && (u.Scheme != "" || !strings.HasPrefix(logout, "/")) {
		return nil, false
	}
	if login == email {
		login = ""
	}
	return &embedInfo{
		base: base, origin: origin, logout: logout,
		session: auth.Session{Email: email, Mode: auth.ModePassword, Login: login, Password: string(pass)},
	}, true
}
