<?php
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Serves Golub inside cPanel webmail, the way cPanel serves Roundcube: at
// /cpsess…/3rdparty/golub/index.php/…, under the user's cPanel session.
//
// cpsrvd runs this as the cPanel user for every request and hands it the session login it gives
// every webmail app: REMOTE_USER plus a temporary user and password (REMOTE_TEMP_USER,
// REMOTE_PASSWORD) that Dovecot and Exim accept as REMOTE_USER/REMOTE_TEMP_USER until the cPanel
// session ends. This script passes the request on to Golub on the loopback interface with that
// login and Golub's GOLUB_EMBED_SECRET, and sends Golub's answer back. Golub keeps no session
// of its own: when the cPanel session ends, so does Golub's.
//
// /etc/golub/cpanel.json: {"backend": "http://127.0.0.1:2097", "secret": "…"}. Every cPanel user
// can read it; the secret only lets someone hand Golub a mail login they already hold.

function golub_fail(int $code, string $why): void
{
    error_log('golub: ' . $why);
    http_response_code($code);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo "Golub webmail is not available right now. Please try again shortly, or use another webmail app.\n";
    exit;
}

$config = json_decode((string) @file_get_contents('/etc/golub/cpanel.json'), true);
$backend = is_array($config) ? rtrim((string) ($config['backend'] ?? ''), '/') : '';
$secret = is_array($config) ? (string) ($config['secret'] ?? '') : '';
if (!preg_match('#^http://(127\.0\.0\.1|\[::1\]|localhost):\d+$#', $backend) || strlen($secret) < 32) {
    golub_fail(503, '/etc/golub/cpanel.json needs "backend" (http://127.0.0.1:port) and "secret"');
}

$user = (string) getenv('REMOTE_USER');
$temp = (string) getenv('REMOTE_TEMP_USER');
$pass = (string) ($_ENV['REMOTE_PASSWORD'] ?? getenv('REMOTE_PASSWORD'));
$token = (string) getenv('cp_security_token');
if ($user === '' || $temp === '' || $pass === '' || $pass === '__HIDDEN__' || !preg_match('#^/cpsess\d+$#', $token)) {
    golub_fail(403, 'cpsrvd gave no session login');
}
// The account's own mailbox signs in as the bare cPanel user name; it sends as user@main-domain.
$email = strpos($user, '@') === false ? $user . '@' . getenv('DOMAIN') : $user;
$base = $token . '/3rdparty/golub/index.php';
$scheme = getenv('HTTPS') === 'on' ? 'https' : 'http';
$host = preg_replace('/[^A-Za-z0-9.\-]/', '', explode(':', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'))[0]);

$path = (string) ($_SERVER['PATH_INFO'] ?? '');
if ($path === '' || $path === '/') {
    // /3rdparty/golub/index.php itself (cpsrvd does not pass on index.php/): open the inbox.
    header('Location: ' . $base . '/mail/INBOX', true, 302);
    exit;
}
if (strpos($path, '..') !== false || $path[0] !== '/') {
    golub_fail(400, 'bad path');
}
$query = (string) ($_SERVER['QUERY_STRING'] ?? '');
$method = (string) $_SERVER['REQUEST_METHOD'];

$headers = [
    'X-Golub-Embed-Secret: ' . $secret,
    'X-Golub-Embed-Email: ' . $email,
    'X-Golub-Embed-Login: ' . $user . '/' . $temp,
    'X-Golub-Embed-Password: ' . base64_encode($pass),
    'X-Golub-Embed-Base: ' . $base,
    'X-Golub-Embed-Origin: ' . $scheme . '://' . $host,
    'X-Golub-Embed-Logout: ' . $token . '/logout/',
    'Expect:',
];
foreach (['HTTP_ACCEPT' => 'Accept', 'HTTP_ACCEPT_LANGUAGE' => 'Accept-Language', 'HTTP_RANGE' => 'Range',
          'HTTP_IF_NONE_MATCH' => 'If-None-Match', 'HTTP_IF_MODIFIED_SINCE' => 'If-Modified-Since'] as $k => $name) {
    if (isset($_SERVER[$k])) {
        $headers[] = $name . ': ' . str_replace(["\r", "\n"], '', $_SERVER[$k]);
    }
}
// Only Golub's own preference cookies; cPanel's session cookies stay here.
$cookies = [];
foreach ($_COOKIE as $k => $v) {
    if (is_string($v) && preg_match('/^golub_[a-z]+$/', $k) && preg_match('/^[A-Za-z0-9_-]*$/', $v)) {
        $cookies[] = "$k=$v";
    }
}
if ($cookies) {
    $headers[] = 'Cookie: ' . implode('; ', $cookies);
}

$body = null;
$type = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
if ($method !== 'GET' && $method !== 'HEAD') {
    if (stripos($type, 'multipart/form-data') === 0) {
        // PHP has already taken the upload apart; put it back together for Golub.
        $boundary = 'golub' . bin2hex(random_bytes(12));
        $body = '';
        foreach ($_POST as $name => $value) {
            if (is_string($value)) {
                $body .= "--$boundary\r\nContent-Disposition: form-data; name=\"" . addcslashes($name, "\"\\\r\n") . "\"\r\n\r\n$value\r\n";
            }
        }
        foreach ($_FILES as $name => $f) {
            $field = preg_replace('/\[\]$/', '', $name);
            $count = is_array($f['name']) ? count($f['name']) : 1;
            for ($i = 0; $i < $count; $i++) {
                $err = is_array($f['error']) ? $f['error'][$i] : $f['error'];
                if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) {
                    http_response_code(413);
                    header('Content-Type: application/json');
                    echo '{"error":"compose.too_large"}';
                    exit;
                }
                if ($err !== UPLOAD_ERR_OK) {
                    continue;
                }
                $fname = is_array($f['name']) ? $f['name'][$i] : $f['name'];
                $ftype = is_array($f['type']) ? $f['type'][$i] : $f['type'];
                $tmp = is_array($f['tmp_name']) ? $f['tmp_name'][$i] : $f['tmp_name'];
                $body .= "--$boundary\r\nContent-Disposition: form-data; name=\"" . addcslashes($field, "\"\\\r\n") .
                    '"; filename="' . addcslashes($fname, "\"\\\r\n") . "\"\r\nContent-Type: " .
                    preg_replace('/[\r\n]/', '', $ftype ?: 'application/octet-stream') . "\r\n\r\n" .
                    file_get_contents($tmp) . "\r\n";
            }
        }
        $body .= "--$boundary--\r\n";
        $headers[] = 'Content-Type: multipart/form-data; boundary=' . $boundary;
    } else {
        $body = file_get_contents('php://input');
        if ($type !== '') {
            $headers[] = 'Content-Type: ' . str_replace(["\r", "\n"], '', $type);
        }
    }
}

// Headers worth passing back; anything else (HSTS, Content-Length) is cpsrvd's business.
$pass_back = ['content-type', 'content-disposition', 'cache-control', 'etag', 'last-modified', 'content-range',
    'accept-ranges', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy',
    'x-robots-tag', 'vary', 'allow'];
$status = 502;
$ch = curl_init($backend . $path . ($query !== '' ? '?' . $query : ''));
curl_setopt_array($ch, [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 300,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_NOBODY => $method === 'HEAD',
    CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$status, $pass_back, $base) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
            $status = (int) $m[1];
            http_response_code($status);
        } elseif (strpos($line, ':') !== false) {
            [$name, $value] = explode(':', rtrim($line, "\r\n"), 2);
            $lname = strtolower(trim($name));
            $value = trim($value);
            if (in_array($lname, $pass_back, true)) {
                header("$name: $value", false);
            } elseif ($lname === 'location') {
                header('Location: ' . (strpos($value, '/') === 0 ? $base . $value : $value));
            } elseif ($lname === 'set-cookie' && stripos($value, 'golub_') === 0) {
                header("Set-Cookie: $value", false);
            }
        }
        return strlen($line);
    },
    CURLOPT_WRITEFUNCTION => function ($ch, $chunk) {
        echo $chunk;
        return strlen($chunk);
    },
]);
if ($body !== null) {
    curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
}
if (curl_exec($ch) === false) {
    $err = curl_error($ch);
    if (!headers_sent()) {
        golub_fail(502, 'Golub did not answer: ' . $err);
    }
}
