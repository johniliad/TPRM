<?php
/**
 * TEMPLATE — copy to your server as  tprm-config.php  next to tprm-secret.php,
 * OUTSIDE the webroot. Never commit the real file anywhere.
 *
 * This file carries the sync-API configuration: MySQL credentials and
 * Cloudflare Access validation settings.
 */

return [
    // Optional alternative to tprm-secret.php / TPRM_ORIGIN_SECRET.
    // 'origin_secret' => 'same-value-as-in-the-cloudflare-transform-rule',

    'mysql' => [
        'host' => 'localhost',
        // 'port' => 3306,
        'db'   => 'your_database_name',
        'user' => 'your_database_user',
        'pass' => 'your_database_password',
    ],

    'cf_access' => [
        // Cloudflare Zero Trust → Networks/Access → your team domain.
        // Looks like: https://yourteam.cloudflareaccess.com
        'team'    => 'https://yourteam.cloudflareaccess.com',
        // The application audience tag: Zero Trust → Access → Applications →
        // your app → Overview → "AUD" (a 64-hex-character string).
        'aud'     => 'paste-the-application-aud-tag-here',
        'enabled' => true,

        // DANGER — development only. When enabled is false, every request is
        // treated as this user WITHOUT any verification. Never use in production.
        // 'dev_email' => 'you@example.com',
    ],
];
