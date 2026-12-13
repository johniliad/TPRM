<?php
/**
 * Shared includes for the TPRM sync API: origin gate, config loader,
 * Cloudflare Access JWT validation. Not a public entry point — direct
 * execution produces no output.
 */

declare(strict_types=1);

/* ---------- Config ---------- */

function tprm_config(): array
{
    static $config = null;
    if ($config !== null) return $config;

    $path = getenv('TPRM_CONFIG_FILE');
    if (!is_string($path) || $path === '') {
        // Default: alongside tprm-secret.php, one level above the webroot.
        $path = dirname(realpath($_SERVER['DOCUMENT_ROOT'] ?: dirname(__DIR__))) . DIRECTORY_SEPARATOR . 'tprm-config.php';
    }
    if (is_file($path)) {
        $value = include $path;
        $config = is_array($value) ? $value : [];
    } else {
        $config = [];
    }
    return $config;
}

/* ---------- Origin gate (same secret as serve.php) ---------- */

function tprm_require_origin_secret(): void
{
    $config = tprm_config();
    $expected = getenv('TPRM_ORIGIN_SECRET');
    if ((!is_string($expected) || $expected === '') && isset($config['origin_secret']) && is_string($config['origin_secret'])) {
        $expected = $config['origin_secret'];
    }
    if (!is_string($expected) || $expected === '') {
        $secretFile = getenv('TPRM_SECRET_FILE');
        if (!is_string($secretFile) || $secretFile === '') {
            $webroot = realpath($_SERVER['DOCUMENT_ROOT'] ?: dirname(__DIR__));
            $secretFile = dirname($webroot) . DIRECTORY_SEPARATOR . 'tprm-secret.php';
        }
        if (is_file($secretFile)) {
            $value = include $secretFile;
            if (is_string($value)) $expected = $value;
        }
    }

    if (!is_string($expected) || strlen($expected) < 16) {
        error_log('TPRM sync api: origin secret not configured');
        http_response_code(503);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"service unavailable"}';
        exit;
    }
    $presented = $_SERVER['HTTP_X_ORIGIN_SECRET'] ?? '';
    if (!is_string($presented) || $presented === '' || !hash_equals($expected, $presented)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"forbidden"}';
        exit;
    }
}

/* ---------- Cloudflare Access JWT validation ---------- */

function base64url_decode(string $data): string
{
    $remainder = strlen($data) % 4;
    if ($remainder !== 0) $data .= str_repeat('=', 4 - $remainder);
    return (string) base64_decode(strtr($data, '-_', '+/'), true);
}

function derLength(int $length): string
{
    if ($length < 128) return chr($length);
    $bytes = '';
    while ($length > 0) {
        $bytes = chr($length & 0xff) . $bytes;
        $length >>= 8;
    }
    return chr(0x80 | strlen($bytes)) . $bytes;
}

function derInteger(string $bytes): string
{
    if ($bytes === '') $bytes = "\0";
    if ((ord($bytes[0]) & 0x80) !== 0) $bytes = "\0" . $bytes;
    return "\x02" . derLength(strlen($bytes)) . $bytes;
}

function derSequence(string $content): string
{
    return "\x30" . derLength(strlen($content)) . $content;
}

function jwkToPem(array $jwk): ?string
{
    if (!isset($jwk['n'], $jwk['e']) || !is_string($jwk['n']) || !is_string($jwk['e'])) return null;
    $modulus = base64url_decode($jwk['n']);
    $exponent = base64url_decode($jwk['e']);
    if ($modulus === '' || $exponent === '') return null;
    $rsaKey = derSequence(derInteger($modulus) . derInteger($exponent));
    // rsaEncryption OID 1.2.840.113549.1.1.1 + NULL parameters
    $algorithm = derSequence("\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01" . "\x05\x00");
    $bitString = "\x03" . derLength(strlen($rsaKey) + 1) . "\x00" . $rsaKey;
    $der = derSequence($algorithm . $bitString);
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function tprm_access_certs(string $teamDomain): array
{
    $cacheFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'tprm-cf-access-certs-' . md5($teamDomain) . '.json';
    if (is_file($cacheFile) && filemtime($cacheFile) > time() - 6 * 3600) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (is_array($cached) && isset($cached['keys'])) return $cached;
    }
    $url = rtrim($teamDomain, '/') . '/cdn-cgi/access/certs';
    $json = @file_get_contents($url);
    if ($json === false) throw new RuntimeException('Unable to fetch Cloudflare Access certs');
    $certs = json_decode($json, true);
    if (!is_array($certs) || !isset($certs['keys']) || !is_array($certs['keys'])) {
        throw new RuntimeException('Malformed Cloudflare Access certs response');
    }
    @file_put_contents($cacheFile, $json, LOCK_EX);
    return $certs;
}

/**
 * Validates the Cloudflare Access JWT and returns the authenticated email.
 * Throws on any validation failure.
 */
function tprm_authenticated_email(array $config): string
{
    $cfAccess = $config['cf_access'] ?? [];
    $enabled = is_array($cfAccess) && ($cfAccess['enabled'] ?? false) === true;

    if (!$enabled) {
        // Explicitly-configured development fallback — never silently on.
        $fallback = is_array($cfAccess) ? ($cfAccess['dev_email'] ?? null) : null;
        if (is_string($fallback) && str_contains($fallback, '@')) {
            return strtolower($fallback);
        }
        throw new RuntimeException('Cloudflare Access is not configured — set cf_access in tprm-config.php');
    }

    $teamDomain = $cfAccess['team'] ?? '';
    $aud = $cfAccess['aud'] ?? '';
    if (!is_string($teamDomain) || !is_string($aud) || $teamDomain === '' || $aud === '') {
        throw new RuntimeException('cf_access requires team and aud');
    }

    // The JWT arrives either in the CF_Authorization cookie or the assertion header.
    $jwt = $_SERVER['HTTP_CF_ACCESS_JWT_ASSERTION'] ?? '';
    if (!is_string($jwt) || $jwt === '') {
        $cookie = $_SERVER['HTTP_COOKIE'] ?? '';
        if (is_string($cookie) && preg_match('/CF_Authorization=([^;]+)/', $cookie, $m) === 1) {
            $jwt = urldecode($m[1]);
        }
    }
    if ($jwt === '') throw new RuntimeException('No Cloudflare Access token presented');

    $parts = explode('.', $jwt);
    if (count($parts) !== 3) throw new RuntimeException('Malformed token');
    [$headerB64, $payloadB64, $signatureB64] = $parts;
    $header = json_decode(base64url_decode($headerB64), true);
    $payload = json_decode(base64url_decode($payloadB64), true);
    if (!is_array($header) || !is_array($payload)) throw new RuntimeException('Malformed token');
    if (($header['alg'] ?? '') !== 'RS256') throw new RuntimeException('Unexpected token algorithm');

    $kid = $header['kid'] ?? '';
    $keys = [];
    try {
        $keys = tprm_access_certs($teamDomain)['keys'];
    } catch (RuntimeException) {
        // Fall through to a single retry with a fresh fetch below.
    }
    $verified = false;
    $signature = base64url_decode($signatureB64);
    foreach ($keys as $jwk) {
        if (!is_array($jwk) || ($jwk['kid'] ?? '') !== $kid) continue;
        $pem = jwkToPem($jwk);
        if ($pem === null) continue;
        $ok = openssl_verify("$headerB64.$payloadB64", $signature, $pem, OPENSSL_ALGO_SHA256);
        if ($ok === 1) { $verified = true; break; }
    }
    if (!$verified) {
        // Key rotation retry: bypass the cache once.
        $cacheFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'tprm-cf-access-certs-' . md5($teamDomain) . '.json';
        if (is_file($cacheFile)) @unlink($cacheFile);
        foreach (tprm_access_certs($teamDomain)['keys'] as $jwk) {
            if (!is_array($jwk) || ($jwk['kid'] ?? '') !== $kid) continue;
            $pem = jwkToPem($jwk);
            if ($pem === null) continue;
            if (openssl_verify("$headerB64.$payloadB64", $signature, $pem, OPENSSL_ALGO_SHA256) === 1) { $verified = true; break; }
        }
    }
    if (!$verified) throw new RuntimeException('Token signature invalid');

    $now = time();
    if (!isset($payload['exp']) || !is_int($payload['exp']) || $payload['exp'] < $now) {
        throw new RuntimeException('Token expired');
    }
    if (($payload['iss'] ?? '') !== rtrim($teamDomain, '/')) {
        throw new RuntimeException('Token issuer mismatch');
    }
    $tokenAud = $payload['aud'] ?? [];
    $audiences = is_array($tokenAud) ? $tokenAud : [$tokenAud];
    if (!in_array($aud, $audiences, true)) throw new RuntimeException('Token audience mismatch');

    $email = $payload['email'] ?? '';
    if (!is_string($email) || !str_contains($email, '@')) throw new RuntimeException('Token carries no email');
    return strtolower($email);
}
