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

## Security response headers — actual production authority

**The effective security headers for `tprm.iliadis.net` are set at the
Cloudflare edge, not by this repository.** `serve.php` emits only
content-type/cache-control on its own responses; `public/_headers` is inert on
Apache/PHP (it is the Cloudflare Pages convention, kept solely as the
version-controlled reference for what the edge should serve). Do not add PHP
header management — a single source of truth at the edge avoids dual-source drift.

The reference policy (`public/_headers`):

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
```

### Operator procedure — hostname-specific, Cloudflare dashboard

The security headers are delivered through a **Response Header** Transform Rule
(or equivalent edge configuration) scoped to the hostname. To adopt or correct:

1. Cloudflare dashboard → zone `iliadis.net` → **Rules → Transform Rules**
   → **Modify Response Header** (this is a different rule type from the
   request-header rule that injects `X-Origin-Secret` — keep them separate).
2. Scope the rule to the hostname: expression
   `http.host eq "tprm.iliadis.net"` — do **not** apply zone-wide; other
   subdomains have their own policies.
3. Set static values exactly as the reference policy above. For the H14-03C
   remediation the two deltas against the originally observed production state are:
   - CSP directive `frame-ancestors 'none'` (was `'self'`) — safe: the
     application contains no iframes and is never framed, including by itself.
     Note `'none'` also forbids any future iframe embed of the demo in another
     site; the previous `'self'` already forbade cross-origin embeds, so the
     practical delta is nil.
   - `Referrer-Policy: no-referrer` (was `same-origin`) — safe: nothing in the
     application reads `document.referrer`, all outbound links already carry
     `rel="noopener noreferrer"`, and every fetch is same-origin.
   Preserve all other directives unchanged.
4. Deploy the rule, then verify (expect exactly the reference values):

   ```powershell
   curl.exe -sI "https://tprm.iliadis.net/" | findstr /i "content-security referrer-policy"
   ```

5. Whenever `public/_headers` changes in the repository, apply the same change
   here in the same release — otherwise the repository overstates production.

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

---

# Sync API — durable per-user storage (PHP + MySQL)

The sync API (`api/sync.php`) stores opaque, checksummed workspace snapshots in
MySQL per authenticated user. The application remains fully functional offline;
sync adds durability and cross-device access. Conflict policy: **last write
wins** — pulling is never automatic and always requires explicit user action.

## 1. Create the MySQL table

Run `deploy/apache/schema.sql` in your database (phpMyAdmin ? SQL tab, or the
mysql CLI). It creates one table, `tprm_sync`.

## 2. Configure Cloudflare Access (passwordless login)

Cloudflare Access handles authentication *before* requests reach the server —
users enter their email, receive a one-time PIN, and Cloudflare passes a signed
JWT to the origin. No passwords anywhere. Free tier covers 50 users.

1. Cloudflare dashboard ? **Zero Trust** (one-time team setup, free)
2. **Access ? Applications ? Add an application ? Self-hosted**
3. Application domain: the same hostname as the app (e.g. `tprm.iliadis.net`),
   path `/` — include subdomains only if needed
4. Policy: **Allow** ? emails: your address(es) — or an email domain/whatever fits
5. After creation, open the application and copy two values into `tprm-config.php`:
   - **Team domain**: Zero Trust ? Settings ? `https://yourteam.cloudflareaccess.com`
   - **AUD tag** (application "Audience" — a 64-hex-character string)

Login method: the default **One-time PIN** needs no configuration — Cloudflare
emails the code itself.

## 3. Create tprm-config.php on the server

Copy `deploy/apache/tprm-config.example.php` to `tprm-config.php` next to
`tprm-secret.php` — outside the webroot — and fill in:

- `mysql`: host, database, user, password (from your hosting control panel)
- `cf_access.team` and `cf_access.aud` from step 2, `enabled: true`

The file is PHP-returning-array — it emits nothing even if misdeployed, and it
is gitignored at any depth in the repository.

## 4. Upload and verify

```powershell
npm run build
npm run package:apache   # deploy-package now includes api/
```

Upload everything (including the new `api/` directory). Then:

```powershell
curl.exe "https://<your-domain>/api/sync.php?ping=1"
```

Expected first visit: a redirect to Cloudflare Access login (in a browser).
After signing in: `{"ok":true,"user":"you@example.com",...}`.

In the app: Settings -> **Cloud sync** shows the connected identity, push/pull
controls, server copies, and the auto-push toggle.

Optional but recommended: set an **encryption passphrase** in the sync panel.
Pushes are then encrypted in the browser (AES-GCM-256, key derived via PBKDF2)
before upload - the server stores ciphertext it cannot read. The passphrase is
held only in the browser tab's memory, is never transmitted, and CANNOT be
recovered if lost: store it in your password manager. You need the same
passphrase to pull the workspace on any device. Pushes also detect a newer
server copy (another device wrote since your last push) and ask before
overwriting it.

## 5. php.ini limits

Backup payloads can exceed default upload limits. If pushes fail with 413 or
empty-body errors, raise in `.user.ini` or the control panel:

```
post_max_size = 24M
upload_max_filesize = 24M
memory_limit = 128M
```

## Security notes — read honestly

- The JWT is verified properly: RS256 signature against Cloudflare's published
  keys (cached 6 h), issuer, audience, expiry — plus a cache-bypass retry for
  key rotation. Do NOT shortcut this by trusting the email header alone.
- `cf_access.dev_email` exists for local development only. It is ignored
  whenever `enabled` is true, and must never be set in production.
- The API independently re-checks the origin secret — the Cloudflare-only
  network path is enforced for API calls exactly as for static files.
- MySQL credentials live only in `tprm-config.php` outside the webroot.
- The server cannot read workspace contents in any meaningful sense beyond the
  envelope wrapper. Payloads are NOT encrypted at rest BY DEFAULT — anyone
  with database read access can read them — but optional end-to-end encryption
  is available: set an encryption passphrase in the Sync panel and pushes are
  encrypted in the browser (AES-GCM-256, PBKDF2-derived key) before upload, so
  the server stores ciphertext it cannot read. The passphrase never leaves the
  browser and is unrecoverable if lost.


## Sync API endpoints beyond the envelope sync

The `api/` directory contains additional endpoints, all behind the same
origin-secret gate and Cloudflare Access authentication:

| Endpoint | Purpose |
|---|---|
| `api/sync.php` | Opaque workspace envelope sync (push/pull) |
| `api/data.php` | Read-only reporting extract - opt-in publish from Settings; serves arrangement/finding/task/signal summaries as JSON for integrations |
| `api/files.php` | Evidence file storage, content-addressed by SHA-256 (15 MiB limit, stored as MySQL blobs, never executable) |
| `api/digest.php` | CLI-only cron script emailing deadline digests - exits 404 if accessed over the web |

### Reporting extract and integrations

Users opt in under Settings -> Cloud sync. The extract is a privacy-bounded
projection (titles, states, dates - never notes or rationales) published after
each sync. Integration consumers read it with the same Cloudflare Access
identity:

```
GET /api/data.php?workspace=<id>&resource=tasks
GET /api/data.php?workspace=<id>&resource=arrangements|findings|signals|meta
```

### Deadline digest cron

```
0 7 * * 1  php /home/you/public_html/api/digest.php >/dev/null 2>&1
```

Test first with `php api/digest.php --dry-run`. Digests go only to users who
opted in and published an extract. Shared-hosting `mail()` deliverability is
inconsistent - check spam folders on the first run. The sender address can be
set via `'digest_from' => 'tprm@yourdomain.com'` in `tprm-config.php`.

### Evidence files

Files upload from the Evidence page once the sync API is reachable. They are
content-addressed: the client hashes before upload, the server re-verifies,
and every download is integrity-checked in the browser. Storage is MySQL
`MEDIUMBLOB` - mind your database size quota on shared hosting.
