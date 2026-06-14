#!/usr/bin/env node
// Copies the canonical core/ library into each app's vendor/ directory, and
// generates each app's manifest.webmanifest and sw.js (with a content-hashed
// precache list) from the templates in core/pwa/.
//
// Edit shared logic ONLY in core/. Run `node pwa/scripts/sync-core.mjs` after
// any change to core/ or to an app's files.
//
// Each app dir under apps/ must contain an app.config.json:
//   { "name": "...", "shortName": "...", "description": "..." }

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = path.join(ROOT, 'core');
const APPS = path.join(ROOT, 'apps');

async function copyDir(src, dst) {
  await fs.mkdir(dst, { recursive: true });
  for (const ent of await fs.readdir(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) await copyDir(s, d);
    else await fs.copyFile(s, d);
  }
}

// Recursively list files under dir, returned as POSIX paths relative to dir.
async function listFiles(dir, base = dir) {
  const out = [];
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await listFiles(full, base)));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

async function syncApp(appDir) {
  const name = path.basename(appDir);
  const config = JSON.parse(await fs.readFile(path.join(appDir, 'app.config.json'), 'utf8'));

  // 1. Copy core/lib and core/ui into vendor/.
  const vendor = path.join(appDir, 'vendor');
  await fs.rm(vendor, { recursive: true, force: true });
  await copyDir(path.join(CORE, 'lib'), path.join(vendor, 'lib'));
  await copyDir(path.join(CORE, 'ui'), path.join(vendor, 'ui'));

  // 2. Generate manifest.webmanifest.
  let manifest = await fs.readFile(path.join(CORE, 'pwa', 'manifest-template.json'), 'utf8');
  manifest = manifest
    .replace(/__NAME__/g, config.name)
    .replace(/__SHORT_NAME__/g, config.shortName)
    .replace(/__DESCRIPTION__/g, config.description);
  await fs.writeFile(path.join(appDir, 'manifest.webmanifest'), manifest);

  // 3. Build precache list: every static asset in the app dir except sw.js.
  const exts = ['.html', '.js', '.css', '.json', '.webmanifest', '.png', '.svg', '.ico'];
  let files = (await listFiles(appDir)).filter(
    (f) => exts.includes(path.extname(f)) && f !== 'sw.js' && f !== 'app.config.json'
  );
  files.unshift('./'); // navigation root
  const precache = Array.from(new Set(files.map((f) => (f === './' ? './' : './' + f))));

  // 4. Content hash -> cache name, so the SW updates when anything changes.
  const hash = crypto.createHash('sha1');
  for (const rel of precache.filter((f) => f !== './')) {
    hash.update(await fs.readFile(path.join(appDir, rel.replace(/^\.\//, ''))));
  }
  const cacheName = `${name}-${hash.digest('hex').slice(0, 8)}`;

  // 5. Generate sw.js.
  let sw = await fs.readFile(path.join(CORE, 'pwa', 'sw-template.js'), 'utf8');
  sw = sw.replaceAll('__CACHE_NAME__', cacheName).replaceAll('__PRECACHE__', JSON.stringify(precache, null, 2));
  await fs.writeFile(path.join(appDir, 'sw.js'), sw);

  console.log(`  synced ${name}: ${precache.length} precached files, cache ${cacheName}`);
}

async function main() {
  const apps = (await fs.readdir(APPS, { withFileTypes: true })).filter((e) => e.isDirectory());
  console.log(`Syncing core -> ${apps.length} app(s)`);
  for (const app of apps) await syncApp(path.join(APPS, app.name));
  console.log('Done.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
