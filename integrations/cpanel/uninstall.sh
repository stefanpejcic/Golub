#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Removes Golub from the server. Settings in /etc/golub.env stay, unless --purge.
set -eu
[ "$(id -u)" = 0 ] || { echo "Run as root." >&2; exit 1; }
prefix=/usr/local/golub
systemctl disable --now golub.service 2>/dev/null || true
rm -f /etc/systemd/system/golub.service
systemctl daemon-reload
if [ -x "$prefix/cpanel/bin/golub-webmail" ]; then "$prefix/cpanel/bin/golub-webmail" --remove; fi
/usr/local/cpanel/bin/unregister_appconfig golub >/dev/null 2>&1 || true
rm -rf /usr/local/cpanel/whostmgr/docroot/cgi/golub /usr/local/cpanel/whostmgr/docroot/addon_plugins/golub.png
rm -rf "$prefix"
if [ "${1:-}" = "--purge" ]; then
	rm -rf /etc/golub /etc/golub.env
	userdel golub 2>/dev/null || true
fi
echo "Golub removed."
