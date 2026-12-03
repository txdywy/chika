#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = __dirname;
const OUT = path.join(process.env.CHTI_OUTPUT_DIR || ROOT, 'social');
const { characters } = require('./quiz-characters.json');
const imageMap = require('./image-map.json');
const cutouts = require('./image-cutouts.json');

function imageFile(rootRelative) {
  if (typeof rootRelative !== 'string' || rootRelative.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Invalid image path');
  }
  const f = path.join(ROOT, rootRelative);
  if (!fs.statSync(f, { throwIfNoEntry: false })?.isFile()) throw new Error('Missing source image: ' + rootRelative);
  return f;
}

function run(output, args) {
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-n',
    '-filter_threads', '1', '-filter_complex_threads', '1',
    ...args, '-frames:v', '1', '-q:v', '2', '-threads', '1', '-update', '1', output
  ], { stdio: 'inherit' });
  if (!fs.statSync(output, { throwIfNoEntry: false })?.size) {
    throw new Error('Empty social image: ' + path.basename(output));
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const staging = fs.mkdtempSync(path.join(path.dirname(OUT), '.social-stage-'));
try {
  run(path.join(staging, 'home.jpg'), [
    '-i', imageFile('og-cover.png'),
    '-vf', 'scale=1200:630:force_original_aspect_ratio=increase,crop=1200:630'
  ]);
  const codes = new Set();
  for (const { code, color } of characters) {
    if (!/^[A-Z]{4}$/.test(code) || codes.has(code)) throw new Error('Invalid or duplicate character code: ' + code);
    codes.add(code);
    const bg = /^#[0-9A-Fa-f]{6}$/.test(color) ? color.replace('#', '0x') : '0xFFF2DB';
    run(path.join(staging, code + '.jpg'), [
      '-f', 'lavfi', '-i', 'color=' + bg + ':s=1200x630',
      '-i', imageFile(cutouts[code] || imageMap[code]),
      '-filter_complex', '[1:v]scale=420:420:force_original_aspect_ratio=decrease[char];[0:v][char]overlay=(W-w)/2:(H-h)/2-12:format=auto'
    ]);
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const file of fs.readdirSync(staging)) fs.renameSync(path.join(staging, file), path.join(OUT, file));
  console.log('Generated ' + (codes.size + 1) + ' social images');
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
