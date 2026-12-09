# Deployment — Apache/PHP behind Cloudflare

The application is a static bundle, but every request to the origin passes through
`serve.php`, a gate that rejects requests lacking the correct `X-Origin-Secret`
header. Only traffic proxied through Cloudflare (which injects the header) is served.

## How it works

```
browser → Cloudflare (Transform Rule adds X-Origin-Secret) → Apache → serve.php
                                                                         │ valid? serve static file
                                                                         │ invalid? 403 Forbidden
direct browser → Apache → serve.php → 403 (no valid header)
```

## Setup

### 1. Build and package

```powershell
npm run build
npm run package:apache
```

This creates `deploy-package/` (gitignored) containing the static files,
`serve.php`, and `.htaccess`. The packaging script **refuses to build the
package if any secret-like file is detected inside it**.

### 2. Generate the secret

```bash
php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
# or: openssl rand -hex 32
```

### 3. Place the secret on the server — outside the webroot

Copy `deploy/apache/tprm-secret.example.php` to the server as `tprm-secret.php`,
**one level above the webroot** (the directory that will contain `serve.php`),
and paste the generated secret as the returned string.

Example layout:

```
/home/you/
├── tprm-secret.php          ← secret, OUTSIDE webroot, never in git
└── public_html/             ← webroot
    ├── .htaccess
    ├── serve.php
    ├── index.html
    └── assets/…
```

Keeping the secret in a `.php` file is deliberate: even if it were accidentally
placed inside the webroot, a web server executes it and outputs nothing —
the secret is never rendered as downloadable text. Alternatives, in order of
preference if your host supports them: the `TPRM_ORIGIN_SECRET` environment
variable, or `TPRM_SECRET_FILE` pointing at an arbitrary path.

### 4. Upload the package

Upload the **contents** of `deploy-package/` into the webroot. If the app lives
in a sub-directory rather than the vhost root, edit `.htaccess` and set
`RewriteBase` accordingly.

### 5. Configure Cloudflare

**Rules → Transform Rules → Modify Request Header**:

| Setting | Value |
|---|---|
| When incoming requests match | All traffic to this hostname |
| Set static | `X-Origin-Secret` = the generated secret |

A *Set static* rule **overwrites any client-supplied value**, so visitors cannot
smuggle the header in themselves. Then verify:

```powershell
# Direct to origin — must be 403:
curl.exe -I "http://<origin-host>/"

# Through Cloudflare — must be 200:
curl.exe -I "https://<your-domain>/"
```

### 6. Rotation

Generate a new secret, update `tprm-secret.php` on the server, update the
Cloudflare Transform Rule. Order matters: update Cloudflare **first** if zero
downtime is needed (brief overlap where the old file still validates is not
possible with a single value — pick a low-traffic window; the exchange takes
seconds either way).

## Git protection

The secret never enters the repository by design — it is created on the server
only. Defense in depth on top of that:

- `.gitignore` blocks `tprm-secret.php` at any depth and `deploy-package/`
- `scripts/package-apache.mjs` scans the package and **refuses to build it** if
  any file resembling a secret (or `.env`) is present
- The example file contains only a placeholder

If a real secret is ever committed by mistake, treat it as compromised: rotate
it immediately (step 6).

## Honest limitations

- A secret header is the standard "origin lock" pattern, but it is **not strong
  authentication**. Anyone who learns the secret can present the header. Stronger
  complements, if your host supports them: Cloudflare **Authenticated Origin Pulls**
  (mTLS client certificates) or firewall/`.htaccess` IP allowlisting restricted to
  Cloudflare's published IP ranges (which change — automate the updates).
- The gate only protects the origin web server. It does not add user
  authentication to the application itself — the app remains a single-operator
  browser-local tool (see `docs/KNOWN_LIMITATIONS.md`).
- `.htaccess` requires `AllowOverride` permitting `mod_rewrite` and `FilesMatch`
  directives — standard on shared Apache hosting but worth confirming.
