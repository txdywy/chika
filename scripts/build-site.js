#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { stampRelease, commitTimestamp } = require('../sync-release-meta');
const { assignPolicy } = require('./site-policy');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const stage = fs.mkdtempSync(path.join(root, '.site-stage-'));
const stickerManifest = 'quiz-stickers-v1.json';
const nativeArt = require('../native-art-v2.json');
const nativeImages = Object.keys(nativeArt.assets);
const data = ['quiz-questions.json', 'quiz-characters.json', 'image-map.json', 'image-cutouts.json', stickerManifest];
const rootFiles = [
  'index.html', '404.html', 'CNAME', 'robots.txt', 'app.js', 'analytics.js',
  'scoring-core.js', 'styles.css', 'quiz-art.js', 'quiz-art.css', 'og-cover.png', '094efadee5c4d5bc0d0b8a928ec436ff.txt',
  ...data
];
const sceneImages = ['meadow', 'night', 'market', 'morning'].map(name => `images/scenes/${name}.webp`);
const assetPreview = 'asset-preview/index.html';
const islandProps = 'images/scenes/island-props-v1.webp';
const filmStickers = ['cave-boat', 'chiikawa', 'hachiware', 'shore-guest', 'shore-pair', 'usagi']
  .map(name => `images/scenes/film/${name}.webp`);
const quizPhoto = 'images/scenes/hong-kong-light-rail.webp';
const companionImages = [
  'chiikawa', 'hachiware', 'usagi', 'trio', 'chii', 'voxel',
  'chiikawa-cutout', 'hachiware-cutout', 'usagi-cutout'
]
  .map(name => `images/companions/${name}.webp`);

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function list(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => {
      const absolute = path.join(dir, entry.name);
      const relative = prefix + entry.name;
      if (entry.isDirectory()) return list(absolute, relative + '/');
      if (entry.isFile()) return [relative];
      throw new Error('Unexpected artifact entry: ' + relative);
    });
}

function audit(page, html) {
  if (/\son[a-z]+\s*=/i.test(html)) throw new Error('Inline event handler: ' + page);
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = match[1];
    if (/\btype="application\/ld\+json"/i.test(attrs)) JSON.parse(match[2]);
    else if (!/\bsrc="\/?[a-z0-9-]+\.js(?:\?v=[0-9a-f]{10})?"/i.test(attrs) || match[2].trim()) {
      throw new Error('Unexpected executable script: ' + page);
    }
  }
  const origin = 'https://chika.hackx64.eu.org';
  const pathName = page.endsWith('/index.html') ? '/' + page.slice(0, -'index.html'.length) : '/' + page;
  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const target = new URL(match[1], origin + pathName);
    if (target.origin !== origin) continue;
    const name = decodeURIComponent(target.pathname);
    const resolved = path.resolve(stage, '.' + name);
    if (resolved !== stage && !resolved.startsWith(stage + path.sep)) throw new Error('Invalid link in ' + page);
    const file = name.endsWith('/') ? path.join(resolved, 'index.html') : resolved;
    if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new Error('Missing local link in ' + page + ': ' + name);
    }
  }
}

function imagePath(base, name) {
  if (typeof name !== 'string' || !name.startsWith('images/') ||
      name.includes('\\') || name.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Invalid image asset: ' + name);
  }
  return path.join(base, name);
}

function copyImage(from, to) {
  if (!fs.lstatSync(from).isFile()) throw new Error('Invalid image file: ' + from);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

try {
  for (const f of rootFiles) fs.copyFileSync(path.join(root, f), path.join(stage, f));
  fs.mkdirSync(path.dirname(path.join(stage, assetPreview)), { recursive: true });
  fs.copyFileSync(path.join(root, assetPreview), path.join(stage, assetPreview));
  const rawStickers = JSON.parse(fs.readFileSync(path.join(root, stickerManifest), 'utf8'));
  const art = require('../quiz-art');
  const stickers = art.normalizeStickerManifest(rawStickers);
  if (rawStickers?.version !== 1 || !Array.isArray(rawStickers.stickers) || stickers.length !== rawStickers.stickers.length) {
    throw new Error('Invalid, repeated or over-limit quiz sticker manifest entries');
  }
  const stickerDigests = new Set();
  for (const {image} of stickers) {
    const from = imagePath(root, image);
    if (!fs.lstatSync(from).isFile()) throw new Error('Invalid quiz sticker file: ' + image);
    const bytes = fs.readFileSync(from);
    if (bytes.length < 16 || bytes.length > 240 * 1024 ||
        bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
      throw new Error('Quiz sticker is not a size-bounded WebP: ' + image);
    }
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (stickerDigests.has(sha)) throw new Error('Quiz sticker duplicates an existing file: ' + image);
    stickerDigests.add(sha);
    copyImage(from, imagePath(stage, image));
  }
  for (const {image} of art.postcards) {
    const from = imagePath(root, image);
    const bytes = fs.readFileSync(from);
    // VP8X alpha flag plus image size and a byte-level cross-deck duplicate check.
    if (bytes.length < 30 || bytes.length > 26 * 1024 ||
        bytes.toString('ascii', 8, 16) !== 'WEBPVP8X' || (bytes[20] & 0x10) === 0) {
      throw new Error('Dialogue art must be a small transparent WebP: ' + image);
    }
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    if (stickerDigests.has(sha)) throw new Error('Dialogue art duplicates an existing file: ' + image);
    stickerDigests.add(sha);
    copyImage(from, imagePath(stage, image));
  }
  if (nativeArt.version !== 2 || JSON.stringify(nativeArt.retiredStickerAliases) !== JSON.stringify(art.removedStickerArtwork)) {
    throw new Error('Native art inventory and saved-attempt migration must stay in sync');
  }
  for (const [before, after] of Object.entries(nativeArt.retiredStickerAliases)) {
    if (stickers.some(s => s.id === before) || !stickers.some(s => s.id === after)) {
      throw new Error('Invalid retired-sticker replacement: ' + before);
    }
    const archived = art.stickerPath(before);
    copyImage(imagePath(root, archived), imagePath(stage, archived));
  }
  for (const f of nativeImages) {
    const credit = nativeArt.assets[f];
    const recognizedSource = url => ['chiikawa.toho-movie.jp','www.anime-chiikawa.jp','www.chiikawaofficial.com'].includes(new URL(url).hostname) && new URL(url).protocol === 'https:';
    if (!recognizedSource(credit.page) || !recognizedSource(credit.source)) throw new Error('Unexpected art source: ' + f);
    const bytes = fs.readFileSync(imagePath(root, f));
    if (bytes.length < 30 || bytes.length > 26 * 1024 ||
        bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 16) !== 'WEBPVP8X' || (bytes[20] & 0x10) === 0) {
      throw new Error('Official art extraction must be a small transparent WebP: ' + f);
    }
    copyImage(imagePath(root, f), imagePath(stage, f));
  }
  if (art.postcards.some(postcard => !Object.hasOwn(nativeArt.assets, postcard.image))) {
    throw new Error('Every active dialogue illustration needs a documented source');
  }

  const map = require('../image-map.json');
  const canonical = new Set(Object.values(map));
  for (const name of canonical) copyImage(imagePath(root, name), imagePath(stage, name));
  for (const [code, name] of Object.entries(require('../image-cutouts.json'))) {
    if (!Object.hasOwn(map, code) || typeof name !== 'string' || !/^images\/cutouts\/[a-z0-9-]+\.webp$/.test(name)) {
      throw new Error('Invalid image cutout: ' + code);
    }
    copyImage(imagePath(root, name), imagePath(stage, name));
  }
  for (const name of [...sceneImages, quizPhoto, islandProps, ...filmStickers, ...companionImages]) copyImage(imagePath(root, name), imagePath(stage, name));
  // Small-slot thumbnails (scripts/make-thumbs.py); app.js derives each path from the code.
  for (const code of Object.keys(map)) {
    const thumb = `images/thumbs/${code.toLowerCase()}-v1.webp`;
    copyImage(imagePath(root, thumb), imagePath(stage, thumb));
  }

  // Previously published image URLs remain reachable for cached HTML and old embeds.
  // Copy the canonical bytes; only new URLs advertise the accurate type on Pages.
  const legacy = require('../image-legacy-aliases.json');
  for (const [old, code] of Object.entries(legacy)) {
    if (!Object.hasOwn(map, code) || canonical.has(old) ||
        !/\.(png|jpe?g)$/i.test(old) || !map[code].endsWith('.webp')) {
      throw new Error('Invalid legacy image alias: ' + old);
    }
    copyImage(imagePath(stage, map[code]), imagePath(stage, old));
  }

  for (const f of ['build-char-pages.js', 'build-social-images.js']) {
    execFileSync(process.execPath, [f], { cwd: root, env: { ...process.env, CHTI_OUTPUT_DIR: stage }, stdio: 'inherit' });
  }

  // Cloudflare caches static assets for hours while HTML is revalidated, so
  // pin every code/data reference to its content hash to avoid version skew.
  const digest = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(stage, f))).digest('hex').slice(0, 10);
  const pin = (text, names) => names.reduce((out, name) => out.replace(
    new RegExp('(["\'(/])' + name.replace(/[.]/g, '\\.') + '(?=["\')])', 'g'),
    '$1' + name + '?v=' + digest(name)), text);
  const artCss = path.join(stage, 'quiz-art.css');
  fs.writeFileSync(artCss, pin(fs.readFileSync(artCss, 'utf8'), [...sceneImages, islandProps, ...filmStickers, ...nativeImages]));
  const appFile = path.join(stage, 'app.js');
  const app = fs.readFileSync(appFile, 'utf8');
  const pinnedApp = pin(app, data);
  if (data.some(name => !pinnedApp.includes(name + '?v='))) throw new Error('Unpinned data fetch in app.js');
  fs.writeFileSync(appFile, pinnedApp);
  const assets = [...data, 'app.js', 'scoring-core.js', 'analytics.js', 'styles.css', 'quiz-art.js', 'quiz-art.css', quizPhoto, islandProps, ...filmStickers, ...companionImages, ...nativeImages.filter(f => !f.startsWith("images/quiz-dialogue"))];

  const files = list(stage);
  for (const f of files.filter(f => f.endsWith('.html'))) {
    const p = path.join(stage, f);
    let html = pin(fs.readFileSync(p, 'utf8'), assets);
    if (f === 'index.html') html = stampRelease(html, commitTimestamp());
    audit(f, html);
    fs.writeFileSync(p, assignPolicy(html));
  }
  const checksums = Object.fromEntries(files.map(f => [
    f, crypto.createHash('sha256').update(fs.readFileSync(path.join(stage, f))).digest('hex')
  ]));
  const commit = git(['rev-parse', 'HEAD']);
  fs.writeFileSync(path.join(stage, 'build-info.json'), JSON.stringify({ commit, files: checksums }, null, 2) + '\n');
  fs.rmSync(out, { recursive: true, force: true });
  fs.renameSync(stage, out);
  console.log('Packaged ' + files.length + ' verified files for ' + commit);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
