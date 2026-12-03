#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function stampRelease(source, timestamp) {
  const utcTime = new Date(timestamp);
  if (!Number.isFinite(utcTime.getTime())) throw new Error('Invalid release timestamp');
  const [date, time] = new Date(utcTime.getTime() + 8 * 60 * 60 * 1000).toISOString().split('T');
  const hm = time.slice(0, 5);
  const version = 'v' + date.replace(/-/g, '.') + '.' + hm.replace(':', '');
  const datetime = date + 'T' + time.slice(0, 8) + '+08:00';
  const versionBlock = /(<strong id="releaseVersion">).*?(<\/strong>)/;
  const dateBlock = /(<time id="releasePublished" datetime=")[^"]*(">).*?(<\/time>)/;
  if (!versionBlock.test(source) || !dateBlock.test(source)) throw new Error('Missing release metadata markup');
  return source
    .replace(versionBlock, (_all, begin, close) => begin + version + close)
    .replace(dateBlock, (_all, begin, quote, close) => begin + datetime + quote + date + ' ' + hm + '（中国时间）' + close);
}

function commitTimestamp() {
  return execFileSync('git', ['log', '-1', '--format=%cI'], { cwd: __dirname, encoding: 'utf8' }).trim();
}

if (require.main === module) {
  const file = path.join(__dirname, 'index.html');
  const source = fs.readFileSync(file, 'utf8');
  const next = stampRelease(source, commitTimestamp());
  if (next !== source) fs.writeFileSync(file, next);
}

module.exports = { stampRelease, commitTimestamp };
