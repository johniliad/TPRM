<?php
/**
 * Evidence file storage API.
 *
 * Files are content-addressed by their SHA-256 hash: the client computes the
 * hash before upload, the server re-verifies it, and downloads are integrity-
 * checkable by the client. Files are never executable on the server - they
 * are stored in MySQL as blobs and served only as application/octet-stream
 * with a content-disposition attachment header.
 *
 *   POST files.php?sha256=<hash>&name=<fileName>   raw binary body - store
 *   GET  files.php?sha256=<hash>                   download
 *   GET  files.php?list=1                          metadata list
 */

declare(strict_types=1);

require __DIR__ . '/_shared.php';
require __DIR__ . '/sync-db.php';

const MAX_FILE_BYTES = 15 * 1024 * 1024;

tprm_require_origin_secret();

$config = tprm_config();
try {
    $email = tprm_authenticated_email($config);
} catch (RuntimeException $e) {
    error_log('TPRM files api: auth failed - ' . $e->getMessage());
    respond(401, ['error' => 'authentication required']);
}

$pdo = db($config);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && isset($_GET['list'])) {
    $stmt = $pdo->prepare('SELECT sha256, file_name AS fileName, bytes, UNIX_TIMESTAMP(uploaded_at) AS uploadedUnix FROM tprm_files WHERE user_email = ? ORDER BY uploaded_at DESC');
    $stmt->execute([$email]);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['bytes'] = (int) $row['bytes'];
        $row['uploadedUnix'] = (int) $row['uploadedUnix'];
    }
    respond(200, ['files' => $rows]);
}

$sha256 = $_GET['sha256'] ?? '';
if (!is_string($sha256) || preg_match('/^[a-f0-9]{64}$/', $sha256) !== 1) {
    respond(400, ['error' => 'sha256 parameter malformed - lowercase hex expected']);
}

if ($method === 'POST' || $method === 'PUT') {
    $body = file_get_contents('php://input');
    if (!is_string($body) || strlen($body) === 0) respond(400, ['error' => 'empty body']);
    if (strlen($body) > MAX_FILE_BYTES) respond(413, ['error' => 'file exceeds 15 MiB limit']);
    $actual = hash('sha256', $body);
    if (!hash_equals($sha256, $actual)) {
        respond(422, ['error' => 'content hash mismatch - upload corrupted or wrong sha256 parameter']);
    }
    $name = $_GET['name'] ?? 'evidence-file';
    if (!is_string($name) || $name === '') $name = 'evidence-file';
    $name = basename(str_replace(["\r", "\n", "\0"], '', $name));
    $stmt = $pdo->prepare('INSERT INTO tprm_files (user_email, sha256, file_name, content, bytes) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE file_name = VALUES(file_name)');
    $stmt->execute([$email, $sha256, $name, $body, strlen($body)]);
    respond(200, ['ok' => true, 'sha256' => $sha256, 'bytes' => strlen($body)]);
}

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT file_name, content, bytes FROM tprm_files WHERE user_email = ? AND sha256 = ?');
    $stmt->execute([$email, $sha256]);
    $row = $stmt->fetch();
    if ($row === false) respond(404, ['error' => 'not found']);
    http_response_code(200);
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9._-]/', '_', $row['file_name']) . '"');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header('Content-Length: ' . (string) $row['bytes']);
    echo $row['content'];
    exit;
}

if ($method === 'DELETE') {
    $stmt = $pdo->prepare('DELETE FROM tprm_files WHERE user_email = ? AND sha256 = ?');
    $stmt->execute([$email, $sha256]);
    respond(200, ['ok' => true]);
}

respond(405, ['error' => 'method not allowed']);
