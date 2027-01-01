# Configuration

<!-- description: Every Golub environment variable: mail server, web server, sessions, single sign-on, defaults for new users, branding and logging, with a complete example. -->

Golub is configured only with environment variables. They are all checked at startup; if one is wrong or missing, Golub exits and names the variable, for example:

```
GOLUB_SECRET_KEY: must decode to 32 bytes, got 9
```

To check settings without starting Golub, run `golub -check`. It prints `configuration ok` or names the variable that is wrong, and exits with status 1 if one is.

## Required

| Variable | Description |
|---|---|
| `GOLUB_IMAP_HOST` | Host name of the IMAP server. Use the name on its certificate. |
| `GOLUB_SECRET_KEY` | Key that encrypts session cookies: 32 random bytes, base64. Create it with `openssl rand -base64 32`. Changing it signs everyone out. |

## Mail server

| Variable | Default | Description |
|---|---|---|
| `GOLUB_IMAP_TLS` | `starttls` | `implicit` (TLS from the start), `starttls` or `none`. |
| `GOLUB_IMAP_PORT` | `993` with `implicit`, otherwise `143` | |
| `GOLUB_SMTP_HOST` | same as `GOLUB_IMAP_HOST` | Submission server for sending. |
| `GOLUB_SMTP_TLS` | `starttls` | Same values as `GOLUB_IMAP_TLS`. |
| `GOLUB_SMTP_PORT` | `465` with `implicit`, otherwise `587` | |
| `GOLUB_TLS_CA` | | Path to an extra CA bundle, for mail servers with a private certificate. |

`none` is only accepted when the host resolves to a loopback or private address, so passwords never cross the internet unencrypted. Certificates are always verified.

Golub saves a copy of every sent message to the Sent folder over IMAP.

## Web server

| Variable | Default | Description |
|---|---|---|
| `GOLUB_LISTEN` | `:8080` | Address and port to listen on. |
| `GOLUB_TLS_CERT` | | Certificate file (PEM, full chain). Set together with `GOLUB_TLS_KEY` to serve HTTPS. |
| `GOLUB_TLS_KEY` | | Private key file (PEM). |
| `GOLUB_TRUST_PROXY` | | Comma-separated CIDRs of reverse proxies, like `127.0.0.1/32,172.16.0.0/12`. Only these may set `X-Forwarded-For` and `X-Forwarded-Proto`. |

See [Installation](Installation#https) for both HTTPS setups.

## Sessions

| Variable | Default | Description |
|---|---|---|
| `GOLUB_SESSION_TTL` | `12h` | How long a sign-in lasts, as a Go duration: `30m`, `8h`, `168h`. |

The session lives only in an encrypted cookie. There is no session store on the server, so restarting Golub does not sign anyone out.

## Single sign-on

| Variable | Default | Description |
|---|---|---|
| `GOLUB_SSO_SECRET` | | Shared secret for SSO tokens, at least 32 characters. Setting it turns SSO on. |
| `GOLUB_MASTER_USER` | | Dovecot master user name, for tokens that carry only the address. Not needed when every token carries the mailbox login. |
| `GOLUB_MASTER_PASSWORD` | | Dovecot master user password. Set with `GOLUB_MASTER_USER`. |

How it works and how to create tokens: [Single sign-on](Single-sign-on).

## Control panels

| Variable | Default | Description |
|---|---|---|
| `GOLUB_EMBED_SECRET` | | Shared secret, at least 32 characters, for a control panel that serves Golub under its own session and passes each request on to Golub with the user's mail login. Golub accepts it only on requests from `127.0.0.1` or `::1`. The [cPanel](cPanel) installer sets it. |

## Defaults for new users

| Variable | Default | Values |
|---|---|---|
| `GOLUB_DEFAULT_LOCALE` | `en` | `en`, `sr-Latn`, `ar` |
| `GOLUB_DEFAULT_THEME` | `system` | `system`, `light`, `dark` |

The language is picked in this order: the SSO token, the user's own choice, the browser's languages, then `GOLUB_DEFAULT_LOCALE`. Users can change both in [Settings](Settings#general) or on the login page.

## Branding

| Variable | Default | Description |
|---|---|---|
| `GOLUB_BRAND_NAME` | `Golub` | Name in the browser tab and on the login page, up to 64 characters. |
| `GOLUB_BRAND_LOGO` | | Path to a `.png`, `.jpg`, `.svg` or `.webp` file, up to 512 KB. |
| `GOLUB_BRAND_LOGO_DARK` | | Logo for the menu and the dark theme, same formats. Without it the logo gets a white plate there. |
| `GOLUB_BRAND_ICON` | | Icon in the browser tab, same formats and `.ico`. |
| `GOLUB_BRAND_ACCENT` | | Accent colour as `#rrggbb`, for example `#2563eb`. |

More in [Branding](Branding).

## Logging

| Variable | Default | Values |
|---|---|---|
| `GOLUB_LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |

Logs are JSON lines on standard output.

## Complete example

```yaml
services:
  golub:
    image: ghcr.io/stefanpejcic/golub:0.3.0
    restart: unless-stopped
    read_only: true
    ports:
      - "127.0.0.1:8080:8080"
    volumes:
      - ./logo.svg:/etc/golub/logo.svg:ro
    environment:
      GOLUB_IMAP_HOST: mail.example.com
      GOLUB_IMAP_TLS: implicit
      GOLUB_SMTP_TLS: implicit
      GOLUB_SECRET_KEY: ${GOLUB_SECRET_KEY}   # in .env, created once with: openssl rand -base64 32
      GOLUB_TRUST_PROXY: "127.0.0.1/32"
      GOLUB_SESSION_TTL: 8h
      GOLUB_DEFAULT_LOCALE: en
      GOLUB_DEFAULT_THEME: system
      GOLUB_BRAND_NAME: "Example Mail"
      GOLUB_BRAND_LOGO: /etc/golub/logo.svg
      GOLUB_BRAND_ACCENT: "#0f766e"
```
