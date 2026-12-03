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

test('previously public image aliases preserve their bytes and are not active image paths', () => {
  const html = read('index.html').toString('utf8');
  for (const [old, code] of Object.entries(legacy)) {
    const target = images[code];
    assert.ok(target && target.endsWith('.webp') && !Object.values(images).includes(old), old);
    assert.deepEqual(read(old), read(target), old);
    assert.ok(!html.includes(old), 'homepage still uses legacy image: ' + old);
  }
});

test('the six film stickers are small transparent WebPs used by the quiz stylesheet', () => {
  const stickers = ['cave-boat', 'chiikawa', 'hachiware', 'shore-guest', 'shore-pair', 'usagi'];
  const css = read('quiz-art.css').toString('utf8');
  let totalSize = 0;
  for (const name of stickers) {
    const asset = `images/scenes/film/${name}.webp`;
    const bytes = read(asset);
    assert.equal(format(bytes), '.webp', asset);
    assert.equal(bytes.subarray(12, 16).toString(), 'VP8X', asset);
    assert.ok(bytes[20] & 0x10, `missing alpha: ${asset}`);
    assert.ok(css.includes(asset), asset);
    totalSize += bytes.length;
  }
  assert.ok(totalSize < 85_000, `film sticker weight: ${totalSize}`);
});
