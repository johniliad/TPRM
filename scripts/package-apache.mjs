/**
 * Builds a deployable Apache/PHP package in deploy-package/ (gitignored):
 *   dist/*  +  serve.php  +  .htaccess
 *
 * The package intentionally contains NO secret. The secret file is created
 * manually on the server, outside the webroot — see docs/DEPLOYMENT.md.
 *
 * Usage: npm run build && node scripts/package-apache.mjs
 */
import { cpSync, copyFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, 'deploy-package');

if (!existsSync(dist)) {
  console.error('dist/ does not exist — run `npm run build` first.');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(dist, out, { recursive: true });
copyFileSync(join(root, 'deploy', 'apache', 'serve.php'), join(out, 'serve.php'));
copyFileSync(join(root, 'deploy', 'apache', '.htaccess'), join(out, '.htaccess'));
cpSync(join(root, 'deploy', 'apache', 'api'), join(out, 'api'), { recursive: true });

// Guard: refuse to package anything that looks like a real secret file.
const forbidden = [];
const scan = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) scan(full);
    else if ( /^tprm-(secret|config)(?!\.example)/.test(entry) || entry === '.env') forbidden.push(full);
  }
};
scan(out);
if (forbidden.length > 0) {
  rmSync(out, { recursive: true, force: true });
  console.error(`REFUSED to package: secret-like file(s) detected: ${forbidden.join(', ')}`);
  process.exit(1);
}

console.log(`Package ready at ${out}`);
console.log('Upload its contents to the webroot. Create tprm-secret.php one level ABOVE the webroot (see docs/DEPLOYMENT.md).');
