'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const images = require('../image-map.json');
const legacy = require('../image-legacy-aliases.json');
const read = file => fs.readFileSync(path.join(root, file));

function format(bytes) {
  if (bytes.subarray(0, 4).toString() === 'RIFF' &&
      bytes.subarray(8, 12).toString() === 'WEBP') return '.webp';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png';
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return '.jpg';
  return null;
}

test('canonical images use an extension that matches their content', () => {
  for (const [code, file] of Object.entries(images)) {
    const ext = path.extname(file).toLowerCase().replace('.jpeg', '.jpg');
    assert.equal(format(read(file)), ext, code);
  }
});

test('every character has a small transparent thumbnail for roster slots', () => {
  for (const code of Object.keys(images)) {
    const file = `images/thumbs/${code.toLowerCase()}-v1.webp`;
    const bytes = read(file);
    assert.equal(bytes.subarray(12, 16).toString(), 'VP8X', file);
    assert.ok(bytes[20] & 0x10, `missing alpha: ${file}`);
    // VP8X canvas size is stored as 24-bit (value - 1) little-endian.
    const width = bytes.readUIntLE(24, 3) + 1;
    const height = bytes.readUIntLE(27, 3) + 1;
    assert.equal(Math.max(width, height), 192, file);
    assert.ok(bytes.length < 12 * 1024, file);
  }
});

test('previously public image aliases preserve their bytes and are not active image paths', () => {
  const html = read('index.html').toString('utf8');
  for (const [old, code] of Object.entries(legacy)) {
    const target = images[code];
    assert.ok(target && target.endsWith('.webp') && !Object.values(images).includes(old), old);
    assert.deepEqual(read(old), read(target), old);
    assert.ok(!html.includes(old), 'homepage still uses legacy image: ' + old);
  }
});

test('official source inventory covers every new cutout and active decoration', () => {
  const native = require('../native-art-v2.json');
  const css = read('quiz-art.css').toString();
  const html = read('index.html').toString();
  for (const [asset, {page,source}] of Object.entries(native.assets)) {
    const bytes = read(asset);
    assert.equal(format(bytes), '.webp', asset);
    assert.equal(bytes.subarray(12, 16).toString(), 'VP8X', asset);
    assert.ok(bytes[20] & 0x10, `missing alpha: ${asset}`);
    assert.ok(bytes.length < 26 * 1024, asset);
    assert.match(page, /^https:\/\//);
    assert.match(source, /^https:\/\//);
  }
  for (const src of `${css}\n${html}`.matchAll(/images\/(?:native-v2\/[^"')]+|companions\/[^"')]+-native-v2)\.webp/g)) {
    assert.ok(Object.hasOwn(native.assets, src[0]), src[0]);
  }
});

test('archived inputs cannot silently return to the current sticker deck', () => {
  const art = require('../quiz-art');
  const native = require('../native-art-v2.json');
  const deck = require('../quiz-stickers-v1.json');
  const active = new Set(art.normalizeStickerManifest(deck).map(s => s.id));
  for (const [id, replacement] of Object.entries(native.retiredStickerAliases)) {
    assert.equal(art.displayStickerPath(id), art.stickerPath(replacement));
    assert.ok(!active.has(id) && active.has(replacement));
  }
});
