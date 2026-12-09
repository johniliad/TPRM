<?php
/**
 * TEMPORARY diagnostic for the TPRM origin gate. Upload next to serve.php,
 * open https://<your-domain>/diag.php in a browser, read the report, then
 * DELETE THIS FILE. It never prints the secret itself — only whether and how
 * it loads.
 */

declare(strict_types=1);
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

$docroot = realpath(__DIR__);
echo "TPRM origin gate diagnostics\n";
echo "============================\n\n";
echo 'PHP version: ', PHP_VERSION, "\n";
echo 'docroot (serve.php dir): ', $docroot, "\n";
echo 'open_basedir: ', (ini_get('open_basedir') ?: '(none)'), "\n\n";

$envSecret = getenv('TPRM_ORIGIN_SECRET');
echo 'TPRM_ORIGIN_SECRET env var: ', (is_string($envSecret) && $envSecret !== '' ? 'set (length ' . strlen($envSecret) . ')' : 'NOT SET'), "\n";

$envFile = getenv('TPRM_SECRET_FILE');
echo 'TPRM_SECRET_FILE env var: ', (is_string($envFile) && $envFile !== '' ? $envFile : 'NOT SET'), "\n";

$secretFile = (is_string($envFile) && $envFile !== '')
    ? $envFile
    : dirname($docroot) . DIRECTORY_SEPARATOR . 'tprm-secret.php';
echo 'resolved secret file path: ', $secretFile, "\n";
echo 'file exists: ', is_file($secretFile) ? 'YES' : 'NO', "\n";

if (is_file($secretFile)) {
    echo 'file readable: ', is_readable($secretFile) ? 'YES' : 'NO', "\n";
    echo 'file size: ', filesize($secretFile), " bytes\n";
    $value = include $secretFile;
    echo 'include return type: ', gettype($value), "\n";
    if (is_string($value)) {
        echo 'secret length: ', strlen($value), " chars\n";
        echo 'secret looks placeholder: ', str_starts_with($value, 'REPLACE-WITH') ? 'YES — you forgot to paste the real secret' : 'no', "\n";
    } else {
        echo "PROBLEM: the file must be valid PHP returning a string, exactly like:\n";
        echo "  <?php return 'your-secret-here';\n";
        echo "A file containing only the bare secret text will NOT work.\n";
    }
} else {
    echo "PROBLEM: serve.php cannot find the secret file at the path above.\n";
    echo "It must be exactly one directory level above the directory containing serve.php.\n";
}

echo "\nHeader presented on THIS request (X-Origin-Secret): ",
    isset($_SERVER['HTTP_X_ORIGIN_SECRET']) ? 'present (length ' . strlen($_SERVER['HTTP_X_ORIGIN_SECRET']) . ')' : 'ABSENT', "\n";
echo "  — if ABSENT while accessing through your Cloudflare domain, the Transform Rule is not applying.\n";
echo "  — if present, compare its value with tprm-secret.php — they must be identical (case-sensitive).\n";

echo "\nDELETE diag.php WHEN DONE.\n";
