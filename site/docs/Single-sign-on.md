# Single sign-on

<!-- description: Send users from a control panel straight into Golub with a signed single-use token, through a Dovecot master user or with the mailbox login. -->

With SSO, a control panel or portal can send its users straight into their mailbox, without asking for the mailbox password again. Golub verifies a short-lived signed token, then signs in to the mail server in one of two ways:

- through a Dovecot **master user**, when the token carries only the address (steps 1 to 3 below);
- with a **mailbox login the panel hands over** inside the token, encrypted, when the panel has one, such as the temporary session login cPanel gives its webmail apps. No master user is needed: see [Tokens with the mailbox login](#tokens-with-the-mailbox-login).

On cPanel you don't need SSO: the [cPanel](cPanel) plugin serves Golub inside the webmail session, the way cPanel serves Roundcube.

## 1. Create a Dovecot master user

A master user can log in as any mailbox: `user@example.com*mastername` with the master password.

With docker-mailserver:

```
docker exec -it mailserver setup dovecot-master add golub 'a-long-random-password'
```

This writes `config/dovecot-masters.cf`. Dovecot also has to accept `*` in login names, so add this line to `config/dovecot.cf` and restart the mail server once:

```
auth_username_chars = abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ01234567890.-_@*
```

On other Dovecot installations, see the Dovecot documentation for master users; the separator must be `*`.

## 2. Configure Golub

```yaml
    environment:
      GOLUB_SSO_SECRET: "at least 32 random characters, shared with the panel"
      GOLUB_MASTER_USER: golub
      GOLUB_MASTER_PASSWORD: "a-long-random-password"
```

Tokens with the mailbox login need only `GOLUB_SSO_SECRET`.

Normal sign-in with a password keeps working next to SSO.

## 3. Create tokens in your panel

The panel builds a payload of five fields separated by `|`:

```
email|expires|nonce|lang|theme
```

| Field | Rules |
|---|---|
| `email` | The mailbox to sign in to. |
| `expires` | Unix timestamp, at most 60 seconds in the future. |
| `nonce` | Random, at least 16 characters. Each token works only once. |
| `lang` | Optional: `en`, `sr-Latn` or `ar`. Leave empty to keep the user's choice. |
| `theme` | Optional: `system`, `light` or `dark`. Leave empty to keep the user's choice. |

The token is `base64url(payload) + "." + base64url(HMAC-SHA256(secret, payload))`, both without `=` padding. The panel then redirects the browser to:

```
https://mail.example.com/sso?token=<token>
```

Empty optional fields still keep their separators: `ana@example.com|1764300000|3f9a…||`.

### PHP

```php
$payload = implode('|', [$email, time() + 60, bin2hex(random_bytes(16)), 'en', 'system']);
$b64 = fn ($s) => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
$token = $b64($payload) . '.' . $b64(hash_hmac('sha256', $payload, $secret, true));
header('Location: https://mail.example.com/sso?token=' . $token);
```

### Python

```python
import base64, hashlib, hmac, secrets, time

def golub_token(email: str, secret: str, lang: str = "", theme: str = "") -> str:
    payload = f"{email}|{int(time.time()) + 60}|{secrets.token_hex(16)}|{lang}|{theme}".encode()
    b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    return b64(payload) + "." + b64(hmac.new(secret.encode(), payload, hashlib.sha256).digest())
```

### Go

```go
func golubToken(email, secret, lang, theme string) string {
	nonce := make([]byte, 16)
	rand.Read(nonce)
	payload := fmt.Sprintf("%s|%d|%x|%s|%s", email, time.Now().Add(time.Minute).Unix(), nonce, lang, theme)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	enc := base64.RawURLEncoding
	return enc.EncodeToString([]byte(payload)) + "." + enc.EncodeToString(mac.Sum(nil))
}
```

## Tokens with the mailbox login

When the panel knows a login for the mailbox, it can put it in the token instead of relying on a master user. Golub then signs in to IMAP and SMTP with that login, like a normal password login, and keeps it only in the encrypted session cookie. `GOLUB_MASTER_USER` is not needed; leave it unset if every token carries a login, so the SSO secret alone opens no mailbox.

The payload gets a sixth field:

```
email|expires|nonce|lang|theme|credentials
```

`credentials` is `login`, a NUL byte, and `password`, encrypted with AES-256-GCM:

- key: HKDF-SHA256 of `GOLUB_SSO_SECRET`, no salt, info `golub sso credentials`, 32 bytes;
- a random 12-byte IV;
- associated data: the first five fields with their separators, `email|expires|nonce|lang|theme`;
- the field is `base64url(IV + ciphertext + tag)` without padding.

The HMAC is then computed over the whole six-field payload, as before. `login` may be empty to sign in as `email`; `email` is still the address the user sends from.

```php
$payload = implode('|', [$email, time() + 60, bin2hex(random_bytes(16)), '', '']);
$key = hash_hkdf('sha256', $secret, 32, 'golub sso credentials');
$iv = random_bytes(12);
$sealed = openssl_encrypt($login . "\0" . $password, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, $payload);
$b64 = fn ($s) => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
$payload .= '|' . $b64($iv . $sealed . $tag);
$token = $b64($payload) . '.' . $b64(hash_hmac('sha256', $payload, $secret, true));
header('Location: https://mail.example.com/sso?token=' . $token);
```

If the login is refused, the user lands on the login page as with any other bad token, and Golub logs `sso login rejected`.

## What happens on errors

If the token is expired, reused, badly signed or malformed, or the mail server refuses the master login or the login in the token, the browser lands on the login page with "The sign-in link is invalid or has expired. Please sign in again." The reason is logged as `sso token rejected` or `sso login rejected`. If the mail server can't be reached, the login page says so instead.

## Security notes

- Keep `GOLUB_SSO_SECRET` and the master password only on the panel and in Golub's environment.
- Tokens are single use: Golub remembers each nonce until the token expires. The nonces live in memory, so if you run several Golub instances behind a load balancer, send `/sso` requests for one user to the same instance. All instances need the same `GOLUB_SECRET_KEY`, so a session started on one works on the others.
- Signing out of an SSO session only ends the Golub session. With a master user, no mailbox password is stored in the cookie; with a login in the token, that login is stored, encrypted, as for a password login.
