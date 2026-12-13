<?php
/**
 * Deadline digest cron script - CLI only, never web-accessible.
 *
 * Reads the published reporting extracts and emails each user their overdue
 * and upcoming deadline tasks. Requires:
 *   - extracts published by the client (opt-in in Settings; the extract must
 *     carry meta.digest = true and meta.digestEmail)
 *   - a working mail() setup on the host
 *
 * Crontab example (weekly, Monday 07:00):
 *   0 7 * * 1  php /home/you/webroot/api/digest.php >/dev/null 2>&1
 *
 * Run manually with --dry-run to preview without sending:
 *   php digest.php --dry-run
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/_shared.php';

$dryRun = in_array('--dry-run', $argv ?? [], true);
$config = tprm_config();
$mysql = $config['mysql'] ?? null;
if (!is_array($mysql)) {
    fwrite(STDERR, "digest: mysql not configured in tprm-config.php\n");
    exit(1);
}

$dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $mysql['host'], $mysql['db']);
if (isset($mysql['port']) && is_int($mysql['port'])) {
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $mysql['host'], $mysql['port'], $mysql['db']);
}
$pdo = new PDO($dsn, $mysql['user'], $mysql['pass'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);

$rows = $pdo->query('SELECT user_email, workspace_key, payload, updated_at FROM tprm_extracts')->fetchAll();
$today = gmdate('Y-m-d');
$soon = gmdate('Y-m-d', time() + 14 * 86400);
$sent = 0;
$skipped = 0;

foreach ($rows as $row) {
    $extract = json_decode((string) $row['payload'], true);
    if (!is_array($extract)) { $skipped++; continue; }
    $meta = $extract['meta'] ?? [];
    if (($meta['digest'] ?? false) !== true) { $skipped++; continue; }
    $recipient = $meta['digestEmail'] ?? $row['user_email'];
    if (!is_string($recipient) || !str_contains($recipient, '@')) { $skipped++; continue; }

    $tasks = $extract['tasks'] ?? [];
    if (!is_array($tasks)) { $skipped++; continue; }
    $overdue = [];
    $upcoming = [];
    foreach ($tasks as $task) {
        if (!is_array($task)) continue;
        if (($task['state'] ?? '') !== 'OPEN') continue;
        $due = $task['dueDate'] ?? null;
        if (!is_string($due) || $due === '') continue;
        $line = sprintf('  [%s] %s (due %s)', $due < $today ? 'OVERDUE' : 'upcoming', $task['title'] ?? 'task', $due);
        if ($due < $today) $overdue[] = $line;
        elseif ($due <= $soon) $upcoming[] = $line;
    }
    if (count($overdue) === 0 && count($upcoming) === 0) { $skipped++; continue; }

    $workspaceName = is_string($meta['workspaceName'] ?? null) ? $meta['workspaceName'] : $row['workspace_key'];
    $subject = sprintf('TPRM deadline digest - %d overdue, %d upcoming', count($overdue), count($upcoming));
    $bodyLines = [
        'TPRM deadline digest for workspace "' . $workspaceName . '"',
        'Generated ' . gmdate('c') . ' from the extract published ' . $row['updated_at'] . ' UTC.',
        '',
        'OVERDUE (' . count($overdue) . '):',
        ...($overdue ?: ['  none']),
        '',
        'DUE WITHIN 14 DAYS (' . count($upcoming) . '):',
        ...($upcoming ?: ['  none']),
        '',
        'This digest is derived from the reporting extract you opted to publish.',
        'Open the TPRM application for the full task list and record context.',
    ];
    $body = implode("\r\n", $bodyLines);
    $headers = 'From: ' . ($config['digest_from'] ?? 'tprm-noreply@localhost') . "\r\n" . 'Content-Type: text/plain; charset=utf-8';

    if ($dryRun) {
        echo "---- to: {$recipient} subject: {$subject}\n{$body}\n\n";
        $sent++;
        continue;
    }
    $ok = @mail($recipient, $subject, $body, $headers);
    if ($ok) {
        $sent++;
        echo "digest: sent to {$recipient}\n";
    } else {
        fwrite(STDERR, "digest: mail() failed for {$recipient} - check host mail configuration\n");
    }
}

echo "digest: {$sent} sent" . ($dryRun ? ' (dry run)' : '') . ", {$skipped} skipped\n";
