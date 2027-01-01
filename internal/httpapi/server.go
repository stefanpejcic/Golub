// SPDX-License-Identifier: GPL-3.0-or-later

// Package httpapi wires the HTTP routes, JSON API and static frontend.
package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"html"
	"io/fs"
	"net/http"
	"net/netip"
	"path"
	"strings"
	"time"

	"github.com/stefanpejcic/golub/internal/auth"
)

// MailAuth verifies IMAP credentials.
type MailAuth interface {
	Check(ctx context.Context, user, pass string) error
}

// Options configures the HTTP handler.
type Options struct {
	Version string
	Static  fs.FS
	HTTPS   bool

	Codec         *auth.Codec
	Mail          MailAuth
	Pool          MailPool
	Proxy         ImageProxy
	SMTP          MailSender
	Watcher       Watcher
	BrandName     string
	BrandAccent   string
	BrandLogo     []byte
	BrandLogoType string
	// BrandLogoDark replaces the logo on dark surfaces
	BrandLogoDark     []byte
	BrandLogoDarkType string
	// BrandIcon replaces the icon in the browser tab
	BrandIcon      []byte
	BrandIconType  string
	SSO            *auth.SSOVerifier
	MasterUser     string
	MasterPassword string
	SessionTTL     time.Duration
	DefaultLocale  string
	DefaultTheme   string
	TrustProxy     []netip.Prefix
	// EmbedSecret turns on embedded mode, for a panel that serves Golub under its own session.
	EmbedSecret string
}

const appCSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
	"frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"

func serveLogo(data []byte, contentType string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if len(data) == 0 {
			http.NotFound(w, r)
			return
		}
		h := w.Header()
		h.Set("Content-Type", contentType)
		h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
		h.Set("Cache-Control", "public, max-age=3600")
		_, _ = w.Write(data) //nolint:gosec // admin-supplied file, served with a sandbox CSP and shown only through <img>
	}
}

// New returns the root handler.
func New(o Options) http.Handler {
	mux := http.NewServeMux()
	brandName := o.BrandName
	if brandName == "" {
		brandName = "Golub"
	}
	mux.HandleFunc("GET /api/brand", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=300")
		writeJSON(w, http.StatusOK, map[string]any{"name": brandName, "accent": o.BrandAccent, "logo": len(o.BrandLogo) > 0, "logoDark": len(o.BrandLogoDark) > 0})
	})
	mux.HandleFunc("GET /brand/logo", serveLogo(o.BrandLogo, o.BrandLogoType))
	mux.HandleFunc("GET /brand/logo-dark", serveLogo(o.BrandLogoDark, o.BrandLogoDarkType))
	// the tab icon has its address in the built page
	if len(o.BrandIcon) > 0 {
		mux.HandleFunc("GET /favicon.svg", serveLogo(o.BrandIcon, o.BrandIconType))
		mux.HandleFunc("GET /favicon.ico", serveLogo(o.BrandIcon, o.BrandIconType))
	}
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "version": o.Version})
	})
	if o.Codec != nil {
		a := newAuthAPI(o)
		mux.HandleFunc("GET /api/session", a.session)
		mux.HandleFunc("POST /api/login", a.login)
		mux.HandleFunc("POST /api/logout", a.logout)
		mux.HandleFunc("POST /api/prefs", a.prefs)
		if o.Pool != nil {
			mux.HandleFunc("GET /api/folders", a.withSession(a.folders))
			mux.HandleFunc("GET /api/messages", a.withSession(a.messages))
			mux.HandleFunc("GET /api/message", a.withSession(a.message))
			mux.HandleFunc("GET /api/message/body", a.withSession(a.messageBody))
			mux.HandleFunc("GET /api/message/part", a.withSession(a.messagePart))
			mux.HandleFunc("POST /api/messages/flag", a.withSession(a.setFlag))
			mux.HandleFunc("POST /api/messages/move", a.withSession(a.move))
			mux.HandleFunc("POST /api/messages/copy", a.withSession(a.copyTo))
			mux.HandleFunc("GET /api/message/raw", a.withSession(a.messageRaw))
			mux.HandleFunc("POST /api/messages/delete", a.withSession(a.remove))
			mux.HandleFunc("POST /api/messages/archive", a.withSession(a.toSpecial("archive", "Archive")))
			mux.HandleFunc("POST /api/messages/spam", a.withSession(a.toSpecial("junk", "Junk")))
			mux.HandleFunc("GET /api/settings", a.withSession(a.getSettings))
			mux.HandleFunc("POST /api/folders/import", a.withSession(a.importFolder))
			mux.HandleFunc("GET /api/folders/export", a.withSession(a.exportFolder))
			mux.HandleFunc("GET /api/pgp", a.withSession(a.getKeyring))
			mux.HandleFunc("PUT /api/pgp", a.withSession(a.putKeyring))
			mux.HandleFunc("GET /api/contacts", a.withSession(a.getContacts))
			mux.HandleFunc("PUT /api/contacts", a.withSession(a.putContacts))
			mux.HandleFunc("POST /api/contacts/import", a.withSession(a.importContacts))
			mux.HandleFunc("GET /api/contacts/export", a.withSession(a.exportContacts))
			mux.HandleFunc("GET /api/quota", a.withSession(a.quota))
			mux.HandleFunc("GET /api/compose/source", a.withSession(a.composeSourceFor))
			mux.HandleFunc("POST /api/compose/draft", a.withSession(a.composeDraft))
			if o.Watcher != nil {
				mux.HandleFunc("GET /api/events", a.withSession(a.events))
			}
			mux.HandleFunc("POST /api/message/unsubscribe", a.withSession(a.unsubscribe))
			if o.SMTP != nil {
				mux.HandleFunc("POST /api/message/receipt", a.withSession(a.receipt))
				mux.HandleFunc("POST /api/compose/send", a.withSession(a.composeSend))
			}
			mux.HandleFunc("PUT /api/settings", a.withSession(a.putSettings))
			for _, op := range []string{"create", "rename", "delete", "empty", "subscribe", "markread"} {
				mux.HandleFunc("POST /api/folders/"+op, a.withSession(a.folderOp(op)))
			}
		}
		if o.SSO != nil {
			mux.HandleFunc("GET /sso", a.sso)
		} else {
			mux.HandleFunc("GET /sso", http.NotFound)
		}
	}
	if o.Proxy != nil {
		mux.Handle("GET /proxy", o.Proxy)
	}
	mux.Handle("/", fallback(spa(o.Static)))
	return embedMiddleware(o.EmbedSecret, securityHeaders(o.HTTPS, http.NewCrossOriginProtection().Handler(gzipAPI(timed(mux)))))
}

func securityHeaders(https bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Content-Security-Policy", appCSP)
		h.Set("X-Robots-Tag", "noindex, nofollow, noarchive")
		if https {
			h.Set("Strict-Transport-Security", "max-age=31536000")
		}
		next.ServeHTTP(w, r)
	})
}

// fallback handles everything no explicit route matched.
func fallback(spa http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.HasPrefix(r.URL.Path, "/api/"):
			writeError(w, http.StatusNotFound, "api.not_found")
		case r.Method != http.MethodGet && r.Method != http.MethodHead:
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, http.StatusText(http.StatusMethodNotAllowed), http.StatusMethodNotAllowed)
		default:
			spa.ServeHTTP(w, r)
		}
	})
}

// spa serves built assets and falls back to index.html for client-side routes.
func spa(static fs.FS) http.Handler {
	files := http.FileServerFS(static)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if name == "" || name == "index.html" {
			serveIndex(w, r, static)
			return
		}
		if _, err := fs.Stat(static, name); err == nil {
			if strings.HasPrefix(name, "assets/") {
				w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			}
			if precompressed(w, r, static, name) {
				return
			}
			files.ServeHTTP(w, r)
			return
		} else if !errors.Is(err, fs.ErrNotExist) || path.Ext(name) != "" {
			http.NotFound(w, r)
			return
		}
		serveIndex(w, r, static)
	})
}

// serveIndex roots the build's relative asset links ("./assets/…") at the base path, since routes like /mail/INBOX sit deeper.
func serveIndex(w http.ResponseWriter, r *http.Request, static fs.FS) {
	b, err := fs.ReadFile(static, "index.html")
	if err != nil {
		http.NotFound(w, r)
		return
	}
	base := html.EscapeString(basePath(r))
	b = bytes.ReplaceAll(b, []byte(`="./`), []byte(`="`+base+`/`))
	b = bytes.Replace(b, []byte("<head>"), []byte(`<head><meta name="golub-base" content="`+base+`">`), 1)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	_, _ = w.Write(b) //nolint:gosec // our own build output; the base path is a validated panel path, escaped above
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

// writeError sends a stable error code that the client translates.
func writeError(w http.ResponseWriter, code int, errCode string) {
	writeJSON(w, code, map[string]string{"error": errCode})
}
