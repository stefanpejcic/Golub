// SPDX-License-Identifier: GPL-3.0-or-later

package imapx

import (
	"strings"
	"sync"

	"github.com/emersion/go-imap/v2"
	"github.com/emersion/go-imap/v2/imapclient"
)

// prefixes caches each connection's personal namespace prefix until the connection closes.
var prefixes sync.Map // *imapclient.Client -> string

// Prefix returns the personal namespace prefix: "INBOX." on cPanel, Courier and other servers that keep
// every folder under INBOX, "" on most others. Such servers refuse to create folders outside it.
func Prefix(c *imapclient.Client) string {
	if p, ok := prefixes.Load(c); ok {
		return p.(string)
	}
	if !c.Caps().Has(imap.CapNamespace) {
		return ""
	}
	ns, err := c.Namespace().Wait()
	if err != nil {
		return "" // not cached: a dropped connection is retried on a new one
	}
	p := ""
	if len(ns.Personal) > 0 {
		p = ns.Personal[0].Prefix
	}
	if _, loaded := prefixes.LoadOrStore(c, p); !loaded {
		go func() {
			<-c.Closed()
			prefixes.Delete(c)
		}()
	}
	return p
}

// Qualify puts a folder name the user typed inside the personal namespace, unless it already is.
func Qualify(c *imapclient.Client, name string) string {
	p := Prefix(c)
	if p == "" || strings.EqualFold(name, "INBOX") || strings.HasPrefix(name, p) {
		return name
	}
	return p + name
}
