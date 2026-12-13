<?php
/**
 * Reporting extract API - read-only integration surface.
 *
 * The browser client optionally publishes a derived reporting extract
 * (arrangement, finding, task and signal summaries) alongside its opaque
 * workspace envelope. This endpoint serves that extract to the authenticated
 * owner and to integration consumers they choose to share access with.
 *
 * The extract is a deliberate, privacy-bounded projection computed in the
 * browser - the server never sees more than what the client chose to publish,
 * and publishing is opt-in in Settings.
 *
 *   PUT  data.php?workspace=<id>              publish extract (raw JSON body)
 *   GET  data.php?workspace=<id>              whole extract
 *   GET  data.php?workspace=<id>&resource=arrangements|findings|tasks|signals|meta
 *                                             one resource slice
 *   GET  data.php?list=1                      published workspaces
 */

declare(strict_types=1);

require __DIR__ . '/_shared.php';
require __DIR__ . '/sync-db.php';

const MAX_EXTRACT_BYTES = 4 * 1024 * 1024;
const RESOURCES = ['arrangements', 'findings', 'tasks', 'signals', 'meta'];

tprm_require_origin_secret();

$config = tprm_config();
try {
    $email = tprm_authenticated_email($config);
} catch (RuntimeException $e) {
    error_log('TPRM data api: auth failed - ' . $e->getMessage());
    respond(401, ['error' => 'authentication required']);
}

$pdo = db($config);
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && isset($_GET['list'])) {
    $stmt = $pdo->prepare('SELECT workspace_key AS workspace, bytes, UNIX_TIMESTAMP(updated_at) AS updatedUnix FROM tprm_extracts WHERE user_email = ? ORDER BY updated_at DESC');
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

if ($method === 'PUT' || $method === 'POST') {
    $body = file_get_contents('php://input');
    if (!is_string($body) || strlen($body) === 0) respond(400, ['error' => 'empty body']);
    if (strlen($body) > MAX_EXTRACT_BYTES) respond(413, ['error' => 'extract exceeds size limit']);
    $decoded = json_decode($body, true);
    if (!is_array($decoded) || !isset($decoded['meta'])) {
        respond(422, ['error' => 'extract must be a JSON object with a meta section']);
    }
    $stmt = $pdo->prepare('INSERT INTO tprm_extracts (user_email, workspace_key, payload, bytes) VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE payload = VALUES(payload), bytes = VALUES(bytes)');
    $stmt->execute([$email, $workspace, $body, strlen($body)]);
    respond(200, ['ok' => true, 'bytes' => strlen($body)]);
}

if ($method === 'GET') {
    $stmt = $pdo->prepare('SELECT payload, UNIX_TIMESTAMP(updated_at) AS updatedUnix FROM tprm_extracts WHERE user_email = ? AND workspace_key = ?');
    $stmt->execute([$email, $workspace]);
    $row = $stmt->fetch();
    if ($row === false) respond(404, ['error' => 'no published extract - enable publishing in Settings and sync first']);
    $extract = json_decode((string) $row['payload'], true);
    if (!is_array($extract)) respond(500, ['error' => 'stored extract corrupted']);
    $resource = $_GET['resource'] ?? '';
    if (is_string($resource) && $resource !== '') {
        if (!in_array($resource, RESOURCES, true)) respond(400, ['error' => 'unknown resource - expected one of ' . implode(', ', RESOURCES)]);
        if (!array_key_exists($resource, $extract)) respond(404, ['error' => 'resource absent from extract']);
        respond(200, [
            'workspace' => $workspace,
            'resource' => $resource,
            'generatedAt' => $extract['meta']['generatedAt'] ?? null,
            'publishedUnix' => (int) $row['updatedUnix'],
            'items' => $extract[$resource],
        ]);
    }
    respond(200, [
        'workspace' => $workspace,
        'publishedUnix' => (int) $row['updatedUnix'],
        'extract' => $extract,
    ]);
}

if ($method === 'DELETE') {
    $stmt = $pdo->prepare('DELETE FROM tprm_extracts WHERE user_email = ? AND workspace_key = ?');
    $stmt->execute([$email, $workspace]);
    respond(200, ['ok' => true]);
}

respond(405, ['error' => 'method not allowed']);
