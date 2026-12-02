// SPDX-License-Identifier: GPL-3.0-or-later

package imapx

import (
	"context"
	"slices"
	"testing"

	"github.com/emersion/go-imap/v2/imapclient"

	"github.com/stefanpejcic/golub/internal/imaptest"
)

// prefixedClient logs in to a server that keeps every folder under INBOX/, like cPanel's Dovecot does under INBOX.
func prefixedClient(t *testing.T, folders ...string) *imapclient.Client {
	t.Helper()
	ep, _ := imaptest.ListenPrefixed(t, "alice@golub.test", "secret", folders...)
	c, err := (&Dialer{Endpoint: ep}).Login(context.Background(), "alice@golub.test", "secret")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = c.Close() })
	return c
}

func folderNames(t *testing.T, c *imapclient.Client) []string {
	t.Helper()
	folders, err := ListFolders(c)
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, f := range folders {
		names = append(names, f.Name)
	}
	return names
}

func TestPrefix(t *testing.T) {
	if p := Prefix(prefixedClient(t)); p != imaptest.Prefix {
		t.Fatalf("prefixed server: %q", p)
	}
	if p := Prefix(seededClient(t, 0)); p != "" {
		t.Fatalf("plain server: %q", p)
	}
}

func TestQualify(t *testing.T) {
	c := prefixedClient(t)
	for in, want := range map[string]string{
		"Projects":       "INBOX/Projects",
		"INBOX":          "INBOX",
		"inbox":          "inbox",
		"INBOX/Projects": "INBOX/Projects",
	} {
		if got := Qualify(c, in); got != want {
			t.Errorf("Qualify(%q) = %q, want %q", in, got, want)
		}
	}
	if got := Qualify(seededClient(t, 0), "Projects"); got != "Projects" {
		t.Errorf("plain server: %q", got)
	}
}

func TestHiddenDocsUnderPrefix(t *testing.T) {
	c := prefixedClient(t)
	for _, doc := range []struct {
		save func(*imapclient.Client, []byte) error
		load func(*imapclient.Client) ([]byte, error)
	}{{SaveSettings, LoadSettings}, {SaveContacts, LoadContacts}, {SaveKeys, LoadKeys}} {
		if err := doc.save(c, []byte(`{"v":1}`)); err != nil {
			t.Fatal(err)
		}
		if err := doc.save(c, []byte(`{"v":2}`)); err != nil {
			t.Fatal(err)
		}
		if data, err := doc.load(c); err != nil || string(data) != `{"v":2}` {
			t.Fatalf("got %q %v", data, err)
		}
	}
	if p, err := ListMessages(c, "INBOX/"+SettingsFolder, 0, 10, Query{}); err != nil || p.Total != 1 {
		t.Fatalf("settings not stored under the prefix: %+v %v", p, err)
	}
	if names := folderNames(t, c); !slices.Equal(names, []string{"INBOX"}) {
		t.Fatalf("hidden folders listed: %v", names)
	}
}

func TestCreateAndRenameUnderPrefix(t *testing.T) {
	c := prefixedClient(t)
	if err := CreateFolder(c, "Projects"); err != nil {
		t.Fatal(err)
	}
	if err := RenameFolder(c, "INBOX/Projects", "Work"); err != nil {
		t.Fatal(err)
	}
	if names := folderNames(t, c); !slices.Contains(names, "INBOX/Work") {
		t.Fatalf("got %v", names)
	}
}

func TestSpecialFolderFallbackUnderPrefix(t *testing.T) {
	c := prefixedClient(t, "INBOX/Trash")
	folders, err := ListFolders(c)
	if err != nil {
		t.Fatal(err)
	}
	if got := SpecialFolder(folders, "trash", "Trash"); got != "INBOX/Trash" {
		t.Fatalf("got %q", got)
	}
}

func TestIsHidden(t *testing.T) {
	for name, want := range map[string]bool{
		SettingsFolder:            true,
		"INBOX." + ContactsFolder: true,
		"INBOX/" + KeysFolder:     true,
		"inbox." + SettingsFolder: true,
		"Work." + SettingsFolder:  false,
		"INBOXX" + SettingsFolder: false,
		"INBOX":                   false,
		"INBOX.Sent":              false,
	} {
		if got := IsHidden(name); got != want {
			t.Errorf("IsHidden(%q) = %v", name, got)
		}
	}
}
