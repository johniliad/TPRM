<?php
/**
 * Shared JSON responder and MySQL connection for the TPRM API endpoints.
 * Not a public entry point.
 */

declare(strict_types=1);

function respond(int $status, mixed $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

function db(array $config): PDO
{
    static $pdo = null;
    if ($pdo !== null) return $pdo;
    $mysql = $config['mysql'] ?? null;
    if (!is_array($mysql)) {
        respond(503, ['error' => 'sync storage not configured - see docs/DEPLOYMENT.md']);
    }
    foreach (['host', 'db', 'user', 'pass'] as $key) {
        if (!isset($mysql[$key]) || !is_string($mysql[$key])) {
            respond(503, ['error' => 'sync storage misconfigured']);
        }
    }
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $mysql['host'], $mysql['db']);
    if (isset($mysql['port']) && is_int($mysql['port'])) {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $mysql['host'], $mysql['port'], $mysql['db']);
    }
    try {
        $pdo = new PDO($dsn, $mysql['user'], $mysql['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $e) {
        error_log('TPRM api: database connection failed - ' . $e->getMessage());
        respond(503, ['error' => 'sync storage unreachable']);
    }
    return $pdo;
}
