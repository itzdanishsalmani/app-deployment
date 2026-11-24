#!/usr/bin/env node
// Publish a new APK: copies it to public/downloads/app-latest.apk and rewrites public/version.json.
//
// Usage:
//   npm run release -- <path/to/app-release.apk> --code 6 --name 1.0.5 --notes "Fixed login" --notes "Faster sync"
//   npm run release -- <apk> --gradle ../MyApp/android/app/build.gradle --notes-file CHANGES.txt
//
// Options:
//   --code <int>          versionCode (must be higher than the current one)
//   --name <string>       versionName shown to users
//   --gradle <path>       read versionCode/versionName from android/app/build.gradle instead
//   --notes <text>        changelog line (repeatable)
//   --notes-file <path>   changelog from a text file (one item per line)
//   --force               mark this as a mandatory update (forceUpdate: true)
//   --date YYYY-MM-DD     release date (default: today)
//   --dry-run             show the new version.json without writing anything

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, openSync, readSync, closeSync, readFileSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = resolve(root, 'public');
const versionPath = resolve(publicDir, 'version.json');
const apkDest = resolve(publicDir, 'downloads', 'app-latest.apk');
const MAX_RELEASE_HISTORY = 20;

function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { notes: [], force: false, dryRun: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) fail(`Missing value for ${a}`);
      return v;
    };
    switch (a) {
      case '--code': opts.code = next(); break;
      case '--name': opts.name = next(); break;
      case '--gradle': opts.gradle = next(); break;
      case '--notes': opts.notes.push(next()); break;
      case '--notes-file': opts.notesFile = next(); break;
      case '--date': opts.date = next(); break;
      case '--force': opts.force = true; break;
      case '--dry-run': opts.dryRun = true; break;
      case '-h': case '--help':
        console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 18).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
        process.exit(0);
      default:
        if (a.startsWith('--')) fail(`Unknown option ${a}`);
        positional.push(a);
    }
  }
  opts.apk = positional[0];
  return opts;
}

function readGradle(path) {
  if (!existsSync(path)) fail(`Gradle file not found: ${path}`);
  const src = readFileSync(path, 'utf8');
  const code = src.match(/versionCode\s*=?\s*(\d+)/);
  const name = src.match(/versionName\s*=?\s*["']([^"']+)["']/);
  if (!code || !name) fail(`Couldn't find versionCode/versionName in ${path}`);
  return { code: code[1], name: name[1] };
}

function isZip(path) {
  const fd = openSync(path, 'r');
  const buf = Buffer.alloc(4);
  readSync(fd, buf, 0, 4, 0);
  closeSync(fd);
  return buf[0] === 0x50 && buf[1] === 0x4b; // "PK"
}

const opts = parseArgs(process.argv.slice(2));

if (!opts.apk) fail('Pass the APK path. Example: npm run release -- ./app-release.apk --code 2 --name 1.0.1 --notes "Bug fixes"');
const apkSrc = resolve(process.cwd(), opts.apk);
if (!existsSync(apkSrc)) fail(`APK not found: ${apkSrc}`);
if (!apkSrc.toLowerCase().endsWith('.apk')) fail('File must end in .apk (AAB files cannot be installed directly).');
if (!isZip(apkSrc)) fail('That file is not a valid APK (not a zip archive).');

if (opts.gradle) {
  const g = readGradle(resolve(process.cwd(), opts.gradle));
  opts.code ??= g.code;
  opts.name ??= g.name;
}
if (!opts.code || !opts.name) fail('Provide --code and --name, or --gradle <path to android/app/build.gradle>.');

const versionCode = Number(opts.code);
if (!Number.isInteger(versionCode) || versionCode < 1) fail(`--code must be a positive integer, got "${opts.code}"`);

let notes = opts.notes.join('\n');
if (opts.notesFile) notes = [notes, readFileSync(resolve(process.cwd(), opts.notesFile), 'utf8').trim()].filter(Boolean).join('\n');
if (!notes) notes = 'Bug fixes and improvements';

const date = opts.date ?? new Date().toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--date must be YYYY-MM-DD');

const current = existsSync(versionPath) ? JSON.parse(readFileSync(versionPath, 'utf8')) : {};
if (current.sha256 && versionCode <= current.latestVersionCode) {
  fail(`versionCode ${versionCode} must be higher than the published ${current.latestVersionCode}. Bump versionCode in android/app/build.gradle and rebuild.`);
}

const config = JSON.parse(readFileSync(resolve(root, 'site.config.json'), 'utf8'));
const siteUrl = String(config.siteUrl || '').replace(/\/+$/, '');
if (!/^https:\/\//.test(siteUrl)) fail('site.config.json "siteUrl" must be an https:// URL.');
if (siteUrl.includes('your-project')) console.warn('⚠ site.config.json still has the placeholder siteUrl. Set it to your real Vercel URL.\n');

const bytes = readFileSync(apkSrc);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const size = statSync(apkSrc).size;
if (size > 95 * 1024 * 1024) console.warn('⚠ APK is over 95 MB. GitHub rejects files over 100 MB, so consider hosting it on GitHub Releases or Firebase Storage instead.\n');

// The starter version.json (no sha256) is a placeholder, so its history is discarded on the first real release.
const isPlaceholder = !current.sha256;
const releases = isPlaceholder ? [] : (current.releases || []).filter(r => r.versionCode < versionCode);
releases.unshift({ versionCode, versionName: opts.name, releaseDate: date, changelog: notes });

const next = {
  latestVersionCode: versionCode,
  latestVersionName: opts.name,
  apkUrl: `${siteUrl}/downloads/app-latest.apk?v=${versionCode}`,
  websiteUrl: `${siteUrl}/`,
  changelog: notes,
  forceUpdate: opts.force,
  releaseDate: date,
  apkSizeBytes: size,
  sha256,
  releases: releases.slice(0, MAX_RELEASE_HISTORY),
};

if (opts.dryRun) {
  console.log(JSON.stringify(next, null, 2));
  console.log('\n(dry run: nothing written)');
  process.exit(0);
}

mkdirSync(dirname(apkDest), { recursive: true });
copyFileSync(apkSrc, apkDest + '.tmp');
renameSync(apkDest + '.tmp', apkDest);
writeFileSync(versionPath + '.tmp', JSON.stringify(next, null, 2) + '\n');
renameSync(versionPath + '.tmp', versionPath);

console.log(`✔ Published ${opts.name} (versionCode ${versionCode}${opts.force ? ', FORCED' : ''})`);
console.log(`  APK:     public/downloads/app-latest.apk (${(size / 1048576).toFixed(1)} MB)`);
console.log(`  SHA-256: ${sha256}`);
console.log('\nNext: deploy with `npx vercel --prod` (or commit and push if Vercel is connected to Git).');
