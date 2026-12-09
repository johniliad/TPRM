<?php
/**
 * TEMPLATE — copy this file to your server as  tprm-secret.php  and place it
 * OUTSIDE the webroot (one level above the directory containing serve.php),
 * or point the TPRM_SECRET_FILE environment variable at it.
 *
 * NEVER copy this file with a real secret into the repository or webroot.
 * The .gitignore already blocks tprm-secret.php, but the correct arrangement
 * is that the file only ever exists on the server.
 *
 * Generate a strong secret, e.g.:
 *   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
 * or
 *   openssl rand -hex 32
 *
 * Then configure the SAME value in Cloudflare:
 *   Rules → Transform Rules → Modify Request Header →
 *   Set static  X-Origin-Secret = <the value below>
 */

return 'REPLACE-WITH-64-HEX-CHARACTERS-OR-LONG-RANDOM-STRING';
