'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, firefox, webkit, devices } = require('playwright');

const root = path.resolve(process.env.CHTI_SITE || path.join(__dirname, '..', 'dist'));
const baseline = process.argv.includes('--baseline');
const snapshotDir = process.env.CHTI_COMPAT_SCREENSHOTS;
const base = 'https://chika.test';
const engines = {
  webkit: [webkit, [
    ['iPhone compact', { ...devices['iPhone SE'], viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } }],
    ['iPhone portrait', devices['iPhone 13']],
    ['iPhone landscape', { ...devices['iPhone 13'], viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 } }],
    ['iPad portrait', devices['iPad Mini']],
    ['iPad landscape', { ...devices['iPad Mini'], viewport: { width: 1024, height: 768 }, screen: { width: 1024, height: 768 } }],
    ['Safari desktop viewport', { viewport: { width: 1440, height: 900 } }],
  ]],
  chromium: [chromium, [
    ['Android phone', { ...devices['Pixel 7'], viewport: { width: 360, height: 800 }, screen: { width: 360, height: 800 } }],
    ['Android landscape', { ...devices['Pixel 7'], viewport: { width: 800, height: 360 }, screen: { width: 800, height: 360 } }],
    ['Chromium desktop viewport', { viewport: { width: 1366, height: 768 } }],
  ]],
  firefox: [firefox, [
    ['Firefox desktop viewport', { viewport: { width: 1280, height: 800 } }],
  ]],
};
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

async function noOverflow(p, step) {
  const sizes = await p.evaluate(() => ({
    client: document.documentElement.clientWidth,
    doc: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  }));
  if (!baseline) assert.ok(sizes.doc <= sizes.client + 1, step + ' horizontal overflow: ' + JSON.stringify(sizes));
  return sizes.doc - sizes.client;
}

async function shoot(p, a, screen) {
  if (!snapshotDir) return;
  await p.screenshot({ path: path.join(snapshotDir, a.replace(/[^a-z0-9-]/gi, '-') + '-' + screen + '.png') });
}

async function routeFiles(page) {
  await page.route(/^https?:\/\//, async route => {
    const u = new URL(route.request().url());
    if (u.origin !== base) return route.abort();
    const filePath = decodeURIComponent(u.pathname);
    const file = path.resolve(root, '.' + filePath, filePath.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return route.fulfill({ status: 404, body: 'Missing artifact' });
    }
    return route.fulfill({ path: file, contentType: mime[path.extname(file)] || 'application/octet-stream' });
  });
}

async function probe(browser, engine, name, device, colorScheme) {
  // Default motion is essential here: reduced-motion-only testing hid actual iPhone drift.
  const p = await browser.newPage({ ...device, colorScheme, reducedMotion: 'no-preference', acceptDownloads: true });
  p.setDefaultTimeout(10_000);
  const label = engine + '-' + name + '-' + colorScheme;
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  try {
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    });
    await routeFiles(p);
    assert.equal((await p.goto(base + '/')).status(), 200);
    await p.locator('#rosterGrid .roster-item[data-code]').first().waitFor({ state: 'attached' });
    await p.waitForFunction(() => !document.querySelector('#startButton').disabled);
    const home = await noOverflow(p, label + ': home');
    await p.locator('.hero .art img').evaluate(el => el.decode());
    if (!baseline && device.hasTouch && (engine === 'chromium' || engine === 'webkit')) {
      const motion = await p.locator('.hero .art').evaluate(el => getComputedStyle(el).animationName);
      assert.equal(motion, 'none', label + ': decorative hero motion on touch');
    }
    await shoot(p, label, 'home');

    if (!device.isMobile) {
      await p.keyboard.press('Tab');
      const keyboard = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      if (!baseline) assert.notEqual(keyboard, 'none', label + ': first tab focus');
    }
    if (!baseline && name === 'iPhone compact') {
      await p.evaluate(() => {
        for (const sheet of document.styleSheets) {
          for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
            if ((sheet.cssRules[i].conditionText || '').includes('color-mix')) sheet.deleteRule(i);
          }
        }
      });
    }
    await p.locator('#startButton').click();
    await p.locator('#questionTitle').waitFor();
    if (!baseline && name === 'iPhone compact') {
      const fill = await p.locator('#progressFill').evaluate(el => ({
        color: getComputedStyle(el).backgroundColor,
        gradient: getComputedStyle(el).backgroundImage,
      }));
      assert.equal(fill.gradient, 'none');
      assert.notEqual(fill.color, 'rgba(0, 0, 0, 0)');
    }
    const quiz = await noOverflow(p, label + ': quiz');
    const quizArt = p.locator('#questionArt');
    const firstArt = baseline ? null : await quizArt.getAttribute('data-code');
    if (!baseline) {
      assert.ok(firstArt, label + ': first art missing');
      await p.waitForFunction(() => document.querySelector('#questionArt img')?.naturalWidth > 0);
      assert.ok(await quizArt.evaluate(el => el.getBoundingClientRect().width <= 64));
    }
    await shoot(p, label, 'quiz');
    const lower = p.locator('.answer-btn').last();
    await lower.evaluate(el => el.scrollIntoView({ block: 'start' }));
    const originalTitle = await p.locator('#questionTitle').evaluate(el => el.getBoundingClientRect().top);
    if (!baseline) {
      await p.evaluate(() => {
        const stage = document.querySelector('#qStage');
        const status = document.querySelector('#progressCount');
        const origin = stage.getBoundingClientRect().left;
        window.__quizMotion = { origin, worstX: 0, worstOverflow: 0, scale: 1, frames: 0, transform: false, reacted: false, done: false };
        const companion = document.querySelector('#quizCompanion');
        companion.addEventListener('animationstart', function onReaction(event) {
          if (event.animationName !== 'companion-reaction' || !event.target.matches('.companion-avatar')) return;
          window.__quizMotion.reacted = true;
          companion.removeEventListener('animationstart', onReaction);
        });
        let first;
        function frame(t) {
          const report = window.__quizMotion;
          if (!/^第\s*2\s*\//.test(status.textContent)) { requestAnimationFrame(frame); return; }
          first ??= t;
          report.frames++;
          report.worstX = Math.max(report.worstX, Math.abs(stage.getBoundingClientRect().left - origin), Math.abs(window.scrollX));
          report.worstOverflow = Math.max(report.worstOverflow, document.documentElement.scrollWidth - document.documentElement.clientWidth);
          report.scale = Math.max(report.scale, window.visualViewport?.scale || 1);
          report.transform ||= getComputedStyle(stage).transform !== 'none';
          if (t - first < 300) requestAnimationFrame(frame);
          else report.done = true;
        }
        requestAnimationFrame(frame);
      });
    }
    await lower.click();
    await p.locator('#progressCount').filter({ hasText: /第 2\s*\// }).waitFor();
    if (!baseline) {
      await p.waitForFunction(() => {
        const r = document.querySelector('#questionTitle').getBoundingClientRect();
        return r.top >= -1 && r.bottom <= window.innerHeight + 1;
      }, undefined, { timeout: 3000 });
    }
    const next = await p.locator('#questionTitle').evaluate(el => {
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), viewport: window.innerHeight };
    });
    if (!baseline) {
      assert.ok(next.top >= -1 && next.bottom <= next.viewport + 1, label + ': next question is out of view ' + JSON.stringify(next));
      await p.waitForFunction(() => window.__quizMotion?.done);
      const motion = await p.evaluate(() => window.__quizMotion);
      assert.ok(motion.frames > 1 && motion.worstX <= 1 && motion.worstOverflow <= 1 && !motion.transform,
        label + ': transient question drift ' + JSON.stringify(motion));
      assert.ok(motion.reacted, label + ': companion did not react to an answer');
      if (device.isMobile) assert.ok(motion.scale <= 1.01, label + ': unexpected zoom ' + JSON.stringify(motion));
      assert.equal(await p.evaluate(() => document.activeElement.id), 'questionTitle', label + ': next question focus');
      assert.notEqual(await quizArt.getAttribute('data-code'), firstArt, label + ': repeated adjacent art');
    }
    await p.locator('#backBtn').click();
    await p.locator('#progressCount').filter({ hasText: /第 1\s*\// }).waitFor();
    if (!baseline) assert.equal(await quizArt.getAttribute('data-code'), firstArt, label + ': art changed on back');
    await p.locator('.answer-btn').first().click();
    await p.locator('#progressCount').filter({ hasText: /第 2\s*\// }).waitFor();
    const secondArt = baseline ? null : await quizArt.getAttribute('data-code');
    await p.reload();
    await p.locator('#resumeContinue').waitFor();
    if (!baseline) assert.equal(await p.locator('#startButton').isVisible(), false, label + ': duplicate start action');
    await p.locator('#resumeContinue').click();
    await p.locator('#progressCount').filter({ hasText: /第 2\s*\// }).waitFor();

    if (!baseline) assert.equal(await quizArt.getAttribute('data-code'), secondArt, label + ': art changed on resume');
    assert.equal((await p.goto(base + '/share/USAG/')).status(), 200);
    await noOverflow(p, label + ': public share');
    await p.getByRole('link', { name: '查看角色详情' }).click();
    await noOverflow(p, label + ': character detail');
    if (!baseline && device.isMobile) {
      assert.ok(await p.evaluate(() => Math.abs((window.visualViewport?.scale || 1) - 1) <= 0.01), label + ': detail auto-zoom');
    }
    await p.goto(base + '/#share/USAG');
    await p.locator('#screenResult.active #resultName').waitFor();
    const result = await noOverflow(p, label + ': result');
    await shoot(p, label, 'result');
    const dock = await p.locator('.dock').evaluate(el => {
      const { left, right } = el.getBoundingClientRect();
      const buttons = [...el.querySelectorAll('button')].map(b => {
        const r = b.getBoundingClientRect();
        return [r.left, r.right, r.height, b.scrollWidth - b.clientWidth];
      });
      return { left, right, buttons, pos: getComputedStyle(el).position };
    });
    if (!baseline) {
      assert.ok(dock.buttons.every(([l, r, h, clip]) => l >= dock.left - 1 && r <= dock.right + 1 && h >= 44 && clip <= 1), label + ': dock clipping');
      if (p.viewportSize().width < 360 || p.viewportSize().height <= 500) assert.equal(dock.pos, 'static');
    }
    await p.locator('#copyButton').click();
    if (!baseline) {
      await p.locator('#copyFeedback').filter({ hasText: /无法自动复制/ }).waitFor();
      assert.equal(await p.locator('#shareCopy').evaluate(el => Number.parseInt(getComputedStyle(el).fontSize, 10)) >= 16, true);
      assert.notEqual(await p.evaluate(() => document.activeElement.id), 'shareCopy', label + ': unexpected clipboard focus');
    }

    if (/compact|iPad landscape|Android|Firefox/.test(name) && !baseline) {
      await p.locator('#downloadButton').click();
      await p.waitForFunction(() => document.querySelector('#posterImage').naturalWidth > 0, undefined, { timeout: 10_000 });
      assert.ok(await p.locator('#posterImage').evaluate(el => el.naturalWidth === 1080));
      const [file] = await Promise.all([p.waitForEvent('download'), p.locator('#posterDownload').click()]);
      assert.equal(file.suggestedFilename(), 'chti-usag.png');
      assert.equal(await file.failure(), null);
    }
    assert.deepEqual(errors, [], label + ': JavaScript errors');
    return { label, home, quiz, result, originalTitle: Math.round(originalTitle), next, dock: dock.pos };
  } finally {
    await p.close();
  }
}

async function main() {
  if (snapshotDir) fs.mkdirSync(snapshotDir, { recursive: true });
  const choice = (process.env.CHTI_COMPAT_ENGINES || 'webkit,chromium,firefox').split(',');
  const out = [];
  for (const engine of choice) {
    const [type, configs] = engines[engine];
    const browser = await type.launch({ timeout: 20_000, executablePath: engine === 'chromium' ? process.env.CHTI_CHROMIUM : undefined });
    try {
      const smoke = baseline ? configs.filter(([name]) => /compact|landscape|viewport/.test(name)) : configs;
      for (const [name, device] of smoke) {
        for (const theme of (name === 'iPhone compact' || /desktop/.test(name)) && !baseline ? ['light', 'dark'] : ['light']) {
          const found = await probe(browser, engine, name, device, theme);
          console.log(JSON.stringify(found));
          out.push(found);
        }
      }
    } finally {
      await browser.close();
    }
  }
  console.log((baseline ? 'Recorded' : 'Passed') + ' ' + out.length + ' engine / device / theme configurations');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
