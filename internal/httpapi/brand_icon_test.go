// SPDX-License-Identifier: GPL-3.0-or-later

package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func TestBrandIcon(t *testing.T) {
	get := func(h http.Handler, path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		return rec
	}
	static := fstest.MapFS{"index.html": {Data: []byte("<!doctype html>")}, "favicon.svg": {Data: []byte("<svg/>")}}
	h := New(Options{Static: static, BrandIcon: []byte("icon"), BrandIconType: "image/png"})
	for _, p := range []string{"/favicon.svg", "/favicon.ico"} {
		if rec := get(h, p); rec.Body.String() != "icon" || rec.Header().Get("Content-Type") != "image/png" {
			t.Errorf("%s: %q %s", p, rec.Body, rec.Header().Get("Content-Type"))
		}
	}
	if rec := get(New(Options{Static: static}), "/favicon.svg"); rec.Body.String() != "<svg/>" {
		t.Errorf("default icon: %q", rec.Body)
	}
}
