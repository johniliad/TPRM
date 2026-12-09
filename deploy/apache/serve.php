<?php
/**
 * TPRM origin gate + static file server for Apache/PHP hosting behind Cloudflare.
 *
 * Every request is rewritten here by .htaccess. Before any file is served, the
 * request must carry the X-Origin-Secret header injected by Cloudflare's
 * Transform Rule. Requests that arrive directly at the origin (or without the
 * correct secret) are rejected.
 *
 * The expected secret is NEVER stored in this repository. It is read, in order:
 *   1. Environment variable TPRM_ORIGIN_SECRET (if the host supports SetEnv)
 *   2. A PHP file returning the secret string, located OUTSIDE the webroot.
 *      Default path: ../tprm-secret.php relative to this script.
 *      Override with environment variable TPRM_SECRET_FILE.
 *
 * The secret file must look like:  <?php return 'your-long-random-secret';
 * Keeping it as a PHP file means it outputs nothing even if it is accidentally
 * exposed inside the webroot.
 */

declare(strict_types=1);

define('TPRM_DOCROOT', realpath(__DIR__));

/* ---------- 1. Load the expected secret ---------- */

$expected = getenv('TPRM_ORIGIN_SECRET');
$diagSecretFile = null;
$diagFileExists = null;
$diagReadable = null;
$diagReturnType = null;
if (!is_string($expected) || $expected === '') {
    $secretFile = getenv('TPRM_SECRET_FILE');
    if (!is_string($secretFile) || $secretFile === '') {
        $secretFile = dirname(TPRM_DOCROOT) . DIRECTORY_SEPARATOR . 'tprm-secret.php';
    }
    $diagSecretFile = $secretFile;
    $diagFileExists = is_file($secretFile);
    $diagReadable = $diagFileExists && is_readable($secretFile);
    if ($diagFileExists) {
        $value = include $secretFile;
        $diagReturnType = gettype($value);
        if (is_string($value)) {
            $expected = $value;
        }
    }
}

if (!is_string($expected) || strlen($expected) < 16) {
    // Fail closed: the gate is misconfigured. Details go to the server error
    // log only — never into the response.
    error_log(sprintf(
        'TPRM origin gate: secret not loaded. docroot=%s secretFile=%s fileExists=%s readable=%s includeReturnType=%s open_basedir=%s',
        TPRM_DOCROOT,
        $diagSecretFile ?? '(env TPRM_ORIGIN_SECRET empty)',
        var_export($diagFileExists, true),
        var_export($diagReadable, true),
        $diagReturnType ?? 'n/a',
        ini_get('open_basedir') ?: '(none)'
    ));
    http_response_code(503);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo 'Service unavailable.';
    exit;
}

/* ---------- 2. Validate the presented header (timing-safe) ---------- */

$presented = $_SERVER['HTTP_X_ORIGIN_SECRET'] ?? '';
if (!is_string($presented) || $presented === '' || !hash_equals($expected, $presented)) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo 'Forbidden.';
    exit;
}

/* ---------- 3. Resolve the requested path safely ---------- */

$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if (!is_string($uriPath) || $uriPath === '') {
    $uriPath = '/';
}

// Strip the sub-directory prefix if the app is not deployed at the vhost root.
$scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
if ($scriptDir !== '' && $scriptDir !== '/' && str_starts_with($uriPath, $scriptDir)) {
    $uriPath = substr($uriPath, strlen($scriptDir));
}
if ($uriPath === '' || $uriPath[0] !== '/') {
    $uriPath = '/' . $uriPath;
}

// Reject traversal and control characters outright.
$decoded = rawurldecode($uriPath);
if (str_contains($decoded, "\0") || preg_match('#(^|/)\.\.(/|$)#', $decoded) === 1) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Bad request.';
    exit;
}

// Never serve dotfiles (.htaccess, .env, ...).
if (preg_match('#(^|/)\.[^/]+$#', $decoded) === 1) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Not found.';
    exit;
}

$relative = ltrim($decoded, '/');
$candidate = $relative === '' ? false : realpath(TPRM_DOCROOT . DIRECTORY_SEPARATOR . $relative);

$docrootPrefix = rtrim(str_replace('\\', '/', TPRM_DOCROOT), '/') . '/';
$isFile = is_string($candidate)
    && str_starts_with(str_replace('\\', '/', $candidate) . '/', $docrootPrefix)
    && is_file($candidate);

if (!$isFile) {
    // SPA fallback: extensionless paths serve the application shell.
    if ($relative === '' || pathinfo($relative, PATHINFO_EXTENSION) === '') {
        $candidate = TPRM_DOCROOT . DIRECTORY_SEPARATOR . 'index.html';
        if (!is_file($candidate)) {
            http_response_code(404);
            header('Content-Type: text/plain; charset=utf-8');
            echo 'Not found.';
            exit;
        }
    } else {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Not found.';
        exit;
    }
}

/* ---------- 4. Serve the file ---------- */

$mimeTypes = [
    'html' => 'text/html; charset=utf-8',
    'js'   => 'text/javascript; charset=utf-8',
    'mjs'  => 'text/javascript; charset=utf-8',
    'css'  => 'text/css; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'map'  => 'application/json; charset=utf-8',
    'svg'  => 'image/svg+xml',
    'png'  => 'image/png',
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'gif'  => 'image/gif',
    'webp' => 'image/webp',
    'ico'  => 'image/x-icon',
    'woff' => 'font/woff',
    'woff2' => 'font/woff2',
    'ttf'  => 'font/ttf',
    'txt'  => 'text/plain; charset=utf-8',
    'xml'  => 'application/xml; charset=utf-8',
    'webmanifest' => 'application/manifest+json',
];

$ext = strtolower(pathinfo($candidate, PATHINFO_EXTENSION));
$mime = $mimeTypes[$ext] ?? 'application/octet-stream';

// Hashed assets emitted by the bundler are immutable; the shell is not.
$isHashedAsset = str_contains(str_replace('\\', '/', $candidate), '/assets/');

header('Content-Type: ' . $mime);
if ($isHashedAsset) {
    header('Cache-Control: public, max-age=31536000, immutable');
} elseif ($ext === 'html') {
    header('Cache-Control: no-cache');
} else {
    header('Cache-Control: public, max-age=3600');
}
header('X-Content-Type-Options: nosniff');
header('Content-Length: ' . filesize($candidate));

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    readfile($candidate);
}
exit;
