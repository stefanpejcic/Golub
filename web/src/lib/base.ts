// SPDX-License-Identifier: GPL-3.0-or-later

// The path Golub is served under, written into the page by the server: "" standalone, or a panel path like /cpsess1/3rdparty/golub/index.php.
export const BASE =
  (typeof document === "undefined"
    ? null
    : document
        .querySelector('meta[name="golub-base"]')
        ?.getAttribute("content")) ?? "";

// Served by a panel: no live updates, and signing out goes through the panel.
export const EMBEDDED = BASE !== "";

// u turns an app path ("/api/session", "/mail/INBOX") into the URL to use in the page.
export function u(path: string): string {
  return BASE + path;
}

// appPath is location.pathname without the base, as the router sees it.
export function appPath(
  pathname = typeof location === "undefined" ? "/" : location.pathname,
): string {
  return BASE && pathname.startsWith(BASE)
    ? pathname.slice(BASE.length) || "/"
    : pathname;
}
