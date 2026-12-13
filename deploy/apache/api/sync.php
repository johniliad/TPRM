<?php
/**
 * TPRM thin sync API.
 *
 * Stores opaque, checksummed workspace backup envelopes in MySQL, keyed by the
 * Cloudflare-Access-authenticated email. The server never parses or validates
 * domain content — the application's own Zod validation runs on import in the
 * browser. Endpoints (all JSON):
 *
 *   GET    sync.php?ping=1              → { ok, user } — availability + identity probe
 *   GET    sync.php?list=1              → { workspaces: [{ workspace, updatedAt, bytes }] }
 *   GET    sync.php?workspace=<id>      → the envelope document, or 404
 *   PUT    sync.php?workspace=<id>      → store envelope (raw JSON body)
 *   DELETE sync.php?workspace=<id>      → remove
 */

declare(strict_types=1);

require __DIR__ . '/_shared.php';
require __DIR__ . '/sync-db.php';

const MAX_PAYLOAD_BYTES = 20 * 1024 * 1024;

tprm_require_origin_secret();

$config = tprm_config();
try {
    $email = tprm_authenticated_email($config);
} catch (RuntimeException $e) {
    error_log('TPRM sync api: auth failed — ' . $e->getMessage());
    respond(401, ['error' => 'authentication required']);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && isset($_GET['ping'])) {
    respond(200, ['ok' => true, 'user' => $email, 'time' => gmdate('c')]);
}

$pdo = db($config);

if ($method === 'GET' && isset($_GET['list'])) {
    $stmt = $pdo->prepare('SELECT workspace_key AS workspace, bytes, UNIX_TIMESTAMP(updated_at) AS updatedUnix FROM tprm_sync WHERE user_email = ? ORDER BY updated_at DESC');
    $stmt->execute([$email]);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['bytes'] = (int) $row['bytes'];
        $row['updatedUnix'] = (int) $row['updatedUnix'];
    }
    respond(200, ['workspaces' => $rows]);
}

$workspace = $_GET['workspace'] ?? '';
if (!is_string($workspace) || preg_match('/^[0-9a-fA-F-]{32,40}$/', $workspace) !== 1) {
    respond(400, ['error' => 'workspace identifier malformed']);
}

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT payload, checksum, UNIX_TIMESTAMP(updated_at) AS updatedUnix FROM tprm_sync WHERE user_email = ? AND workspace_key = ?');
    $stmt->execute([$email, $workspace]);
    $row = $stmt->fetch();
    if ($row === false) respond(404, ['error' => 'not found']);
    // Stream the stored envelope verbatim — it is already a JSON document.
    http_response_code(200);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Sync-Checksum: ' . $row['checksum']);
    header('X-Sync-Updated: ' . $row['updatedUnix']);
    echo $row['payload'];
    exit;
}

if ($method === 'PUT' || $method === 'POST') {
    $body = file_get_contents('php://input');
    if ($body === false || $body === '') respond(400, ['error' => 'empty payload']);
    if (strlen($body) > MAX_PAYLOAD_BYTES) respond(413, ['error' => 'payload too large']);

    // Sanity-check the envelope shape. Domain validation stays client-side —
    // the server treats content as opaque beyond this.
    $decoded = json_decode($body, true);
    if (!is_array($decoded)
        || ($decoded['format'] ?? '') !== 'TPRM_BACKUP'
        || ($decoded['workspaceId'] ?? '') !== $workspace
        || !is_string($decoded['checksum'] ?? null)
        || preg_match('/^[0-9a-f]{64}$/', $decoded['checksum']) !== 1) {
        respond(422, ['error' => 'payload is not a valid workspace envelope']);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO tprm_sync (user_email, workspace_key, payload, checksum, bytes) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE payload = VALUES(payload), checksum = VALUES(checksum), bytes = VALUES(bytes)'
    );
    $stmt->execute([$email, $workspace, $body, $decoded['checksum'], strlen($body)]);
    respond(200, ['ok' => true, 'bytes' => strlen($body)]);
}

if ($method === 'DELETE') {
    $stmt = $pdo->prepare('DELETE FROM tprm_sync WHERE user_email = ? AND workspace_key = ?');
    $stmt->execute([$email, $workspace]);
    respond(200, ['ok' => true, 'deleted' => $stmt->rowCount()]);
}

respond(405, ['error' => 'method not allowed']);
