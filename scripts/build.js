// SPDX-License-Identifier: MIT
/* Build script — bundles the extension into a distributable .zip
 *
 * 1. Reads config.js for the canonical version
 * 2. Validates manifest.json version matches
 * 3. Walks src/ + html/ + icons/ and copies to dist/{name}-{version}/
 * 4. Zips the directory
 *
 * Usage: node scripts/build.js
 */

import {
  readFileSync,
  copyFileSync,
  mkdirSync,
  rmSync,
  existsSync,
  readdirSync,
  statSync,
} from 'fs';
import { resolve, dirname, relative } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG = resolve(ROOT, 'src', 'common', 'config.js');
const MANIFEST = resolve(ROOT, 'manifest.json');

/* Read canonical version from config.js */
var configSrc = readFileSync(CONFIG, 'utf-8');
var versionMatch = configSrc.match(/version:\s*'([^']+)'/);
if (!versionMatch) {
  console.error('ERROR: Could not find version in src/common/config.js');
  process.exit(1);
}
var version = versionMatch[1];

/* Validate manifest.json matches */
var manifest = JSON.parse(readFileSync(MANIFEST, 'utf-8'));
if (manifest.version !== version) {
  console.error(
    `ERROR: manifest.json version ("${manifest.version}") does not match ` +
      `config.js version ("${version}"). Update manifest.json to match.`,
  );
  process.exit(1);
}

/* lowercased zip name is predictable across case-sensitive filesystems (ext4, XFS) */
var name = manifest.name.replace(/\s+/g, '-').toLowerCase();
var outDir = resolve(ROOT, 'dist', `${name}-${version}`);
var zipPath = resolve(ROOT, 'dist', `${name}-${version}.zip`);

if (existsSync(outDir)) {
  rmSync(outDir, { recursive: true });
}
mkdirSync(outDir, { recursive: true });

/* Copy all files from src/, icons/, and root manifest */
copyDir(ROOT, 'manifest.json');
copyDir(ROOT, 'src');
copyDir(ROOT, 'icons');

function copyDir(root, sub) {
  var src = resolve(root, sub);
  if (!existsSync(src)) {
    return;
  }
  var st = statSync(src);
  if (st.isFile()) {
    var dst = resolve(outDir, sub);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    return;
  }
  walk(src, function (filePath) {
    var rel = relative(root, filePath);
    var dst = resolve(outDir, rel);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(filePath, dst);
  });
}

function walk(dir, fn) {
  var entries = readdirSync(dir);
  for (var i = 0; i < entries.length; i++) {
    var full = resolve(dir, entries[i]);
    var st = statSync(full);
    if (st.isDirectory()) {
      walk(full, fn);
    } else if (st.isFile()) {
      fn(full);
    }
  }
}

/* Zip it — child_process dynamically imported so a missing `zip` binary fails here, not at startup */
var { execSync } = await import('child_process');
execSync(`cd dist && zip -r "${name}-${version}.zip" "${name}-${version}"`, { stdio: 'inherit' });

console.log(`\n✓ Built: ${zipPath}`);
