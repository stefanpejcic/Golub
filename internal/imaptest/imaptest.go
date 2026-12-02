// SPDX-License-Identifier: GPL-3.0-or-later

// Package imaptest runs an in-memory IMAP server for tests.
package imaptest

import (
	"context"
	"net"
	"strconv"
	"strings"
	"testing"

	"github.com/emersion/go-imap/v2"
	"github.com/emersion/go-imap/v2/imapserver"
	"github.com/emersion/go-imap/v2/imapserver/imapmemserver"

	"github.com/stefanpejcic/golub/internal/config"
)

// Listen serves mem on a loopback port until the test ends.
func Listen(t testing.TB, mem *imapmemserver.Server) config.Endpoint {
	t.Helper()
	return serve(t, mem.NewSession)
}

// Prefix is the personal namespace ListenPrefixed reports, as cPanel and Courier-style Dovecot setups do with "INBOX.".
const Prefix = "INBOX/"

// ListenPrefixed serves one user like a server whose personal namespace is Prefix:
// NAMESPACE reports it, and folders outside it cannot be created, selected or appended to.
// The user gets an INBOX plus folders, which should carry the prefix.
func ListenPrefixed(t testing.TB, name, pass string, folders ...string) (config.Endpoint, *imapmemserver.User) {
	t.Helper()
	u := imapmemserver.NewUser(name, pass)
	for _, f := range append([]string{"INBOX"}, folders...) {
		if err := u.Create(f, nil); err != nil {
			t.Fatal(err)
		}
	}
	users := map[string]*imapmemserver.User{name: u}
	return serve(t, func() imapserver.Session { return &prefixedSession{users: users} }), u
}

type prefixedSession struct {
	*imapmemserver.UserSession // nil until login

	users map[string]*imapmemserver.User
}

func (s *prefixedSession) Login(username, password string) error {
	u := s.users[username]
	if u == nil {
		return imapserver.ErrAuthFailed
	}
	if err := u.Login(username, password); err != nil {
		return err
	}
	s.UserSession = imapmemserver.NewUserSession(u)
	return nil
}

var errNamespace = &imap.Error{Type: imap.StatusResponseTypeNo, Text: "Client tried to access nonexistent namespace."}

func inNamespace(name string) bool {
	return strings.EqualFold(name, "INBOX") || strings.HasPrefix(name, Prefix)
}

func (s *prefixedSession) Namespace() (*imap.NamespaceData, error) {
	return &imap.NamespaceData{Personal: []imap.NamespaceDescriptor{{Prefix: Prefix, Delim: '/'}}}, nil
}

func (s *prefixedSession) Create(name string, options *imap.CreateOptions) error {
	if !inNamespace(name) {
		return errNamespace
	}
	return s.UserSession.Create(name, options)
}

func (s *prefixedSession) Rename(from, to string, options *imap.RenameOptions) error {
	if !inNamespace(to) {
		return errNamespace
	}
	return s.UserSession.Rename(from, to, options)
}

func (s *prefixedSession) Select(name string, options *imap.SelectOptions) (*imap.SelectData, error) {
	if !inNamespace(name) {
		return nil, errNamespace
	}
	return s.UserSession.Select(name, options)
}

func (s *prefixedSession) Append(name string, r imap.LiteralReader, options *imap.AppendOptions) (*imap.AppendData, error) {
	if !inNamespace(name) {
		return nil, errNamespace
	}
	return s.UserSession.Append(name, r, options)
}

func serve(t testing.TB, newSession func() imapserver.Session) config.Endpoint {
	t.Helper()
	srv := imapserver.New(&imapserver.Options{
		NewSession: func(*imapserver.Conn) (imapserver.Session, *imapserver.GreetingData, error) {
			return newSession(), nil, nil
		},
		Caps:         imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapIMAP4rev2: {}, imap.CapSpecialUse: {}, imap.CapListStatus: {}},
		InsecureAuth: true,
	})
	l, err := (&net.ListenConfig{}).Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go func() { _ = srv.Serve(l) }()
	t.Cleanup(func() { _ = srv.Close() })
	host, port, _ := net.SplitHostPort(l.Addr().String())
	p, _ := strconv.Atoi(port)
	return config.Endpoint{Host: host, Port: p, TLS: config.TLSNone}
}

// User creates a user with an INBOX plus the given extra folders.
func User(t testing.TB, mem *imapmemserver.Server, name, pass string, folders ...string) *imapmemserver.User {
	t.Helper()
	u := imapmemserver.NewUser(name, pass)
	for _, f := range append([]string{"INBOX"}, folders...) {
		if err := u.Create(f, nil); err != nil {
			t.Fatal(err)
		}
	}
	mem.AddUser(u)
	return u
}
