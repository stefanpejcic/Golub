#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Installs or upgrades Golub on a cPanel server, as a service next to cPanel's own mail stack:
#
#   - the golub binary in /usr/local/golub, run by systemd as the unprivileged user golub and
#     listening on the loopback interface only;
#   - its settings in /etc/golub.env, edited in WHM under Plugins > Golub Webmail;
#   - Golub in cPanel's webmail app list next to Roundcube, served the way Roundcube is, at
#     /cpsess…/3rdparty/golub/ on the webmail port, under the user's cPanel session;
#   - the WHM page, which also updates Golub from GitHub releases.
#
# Run as root from an unpacked release archive (golub, LICENSE, cpanel/):
#
#   curl -fsSLO https://github.com/stefanpejcic/Golub/releases/latest/download/golub-linux-amd64.tar.gz
#   tar xzf golub-linux-amd64.tar.gz && sh cpanel/install.sh
#
# Settings already in /etc/golub.env are kept; missing secrets are created.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
binary=$here/../golub
while [ $# -gt 0 ]; do
	case "$1" in
	--binary) binary=$2; shift 2 ;;
	*) echo "usage: sh install.sh [--binary path/to/golub]" >&2; exit 2 ;;
	esac
done

prefix=/usr/local/golub
env=/etc/golub.env

[ "$(id -u)" = 0 ] || { echo "Run as root." >&2; exit 1; }
[ -x /usr/local/cpanel/cpanel ] || { echo "This is not a cPanel server." >&2; exit 1; }
[ -f "$binary" ] || { echo "No golub binary at $binary." >&2; exit 1; }
"$binary" -version >/dev/null 2>&1 || { echo "$binary does not run on this machine." >&2; exit 1; }

say() { printf '%s\n' "$*"; }

# --- binary and plugin files ---------------------------------------------------------------
id golub >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /sbin/nologin golub
install -d -m 755 "$prefix" /etc/golub
install -m 755 "$binary" "$prefix/golub.new"
mv -f "$prefix/golub.new" "$prefix/golub"
if [ "$here" != "$prefix/cpanel" ]; then
	rm -rf "$prefix/cpanel.new"
	cp -r "$here" "$prefix/cpanel.new"
	rm -rf "$prefix/cpanel"
	mv "$prefix/cpanel.new" "$prefix/cpanel"
fi
chmod 755 "$prefix/cpanel/bin/"*
say "Golub $("$prefix/golub" -version) installed in $prefix."

# --- settings -------------------------------------------------------------------------------
umask 077
if [ ! -f "$env" ]; then
	cat >"$env" <<EOF
GOLUB_LISTEN=127.0.0.1:8095
GOLUB_IMAP_HOST=127.0.0.1
GOLUB_IMAP_TLS=none
GOLUB_SMTP_TLS=none
EOF
	say "Created $env."
fi
grep -q '^GOLUB_SECRET_KEY=.' "$env" || printf 'GOLUB_SECRET_KEY=%s\n' "$(openssl rand -base64 32)" >>"$env"
grep -q '^GOLUB_EMBED_SECRET=.' "$env" || printf 'GOLUB_EMBED_SECRET=%s\n' "$(openssl rand -hex 32)" >>"$env"
chmod 600 "$env"
umask 022

# --- service --------------------------------------------------------------------------------
install -m 644 "$here/systemd/golub.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet golub.service
if ! "$prefix/cpanel/bin/golub-envrun" "$prefix/golub" -check >/dev/null; then
	"$prefix/cpanel/bin/golub-envrun" "$prefix/golub" -check || true
	echo "Fix $env (or the settings in WHM), then run: systemctl restart golub" >&2
	exit 1
fi
systemctl restart golub.service

# --- webmail app ----------------------------------------------------------------------------
"$prefix/cpanel/bin/golub-webmail"

# --- WHM page -------------------------------------------------------------------------------
install -d -m 755 /usr/local/cpanel/whostmgr/docroot/cgi/golub /usr/local/cpanel/whostmgr/docroot/addon_plugins
install -m 700 "$here/whm/index.cgi" /usr/local/cpanel/whostmgr/docroot/cgi/golub/index.cgi
install -m 644 "$here/whm/golub.png" /usr/local/cpanel/whostmgr/docroot/addon_plugins/golub.png
/usr/local/cpanel/bin/register_appconfig "$here/whm/golub.conf" >/dev/null

sleep 1
if systemctl is-active --quiet golub.service; then
	say "Golub is in cPanel's webmail app list, next to Roundcube."
	say "Settings and updates: WHM > Plugins > Golub Webmail."
else
	echo "Golub did not start; see: journalctl -u golub" >&2
	exit 1
fi
