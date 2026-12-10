'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const dist = path.resolve(__dirname, '..', 'dist');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.webp': 'image/webp'
};
const prod = 'https://chika.hackx64.eu.org';
const live = process.argv.includes('--live');

async function main() {
  let base = prod;
  let server;
  if (!live) {
    server = http.createServer((req, res) => {
      const route = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = path.resolve(dist, '.' + route, route.endsWith('/') ? 'index.html' : '');
      if (!file.startsWith(dist + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
  }
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHTI_CHROMIUM || undefined });
    const passes = [];
    if (!live) {
      const map = require('../image-map.json');
      const aliases = require('../image-legacy-aliases.json');
      const url = value => base + '/' + value.split('/').map(encodeURIComponent).join('/');
      await Promise.all(Object.entries(aliases).map(async ([old, code]) => {
        const [prior, canonical] = await Promise.all([fetch(url(old)), fetch(url(map[code]))]);
        assert.equal(prior.status, 200, old);
        assert.equal(canonical.status, 200, map[code]);
        assert.match(canonical.headers.get('content-type'), /^image\/webp(?:;|$)/i);
        assert.deepEqual(Buffer.from(await prior.arrayBuffer()), Buffer.from(await canonical.arrayBuffer()), old);
      }));
      passes.push('all legacy role image URLs match canonical WebP bytes and new MIME');
    }

    async function context({ prepare, userAgent } = {}) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        reducedMotion: 'reduce', acceptDownloads: true, userAgent
      });
      page.setDefaultTimeout(9000);
      const errors = [];
      const violations = [];
      const attemptedExternal = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        // Cloudflare's edge may inject its own beacon on production; page code must not need it.
        if (/violates the following Content Security Policy/i.test(m.text()) &&
            !/static\.cloudflareinsights\.com/.test(m.text())) violations.push(m.text());
      });
      let failQuestions = 0;
      if (prepare) await page.addInitScript(prepare);
      await page.route('**/*', async route => {
        const request = new URL(route.request().url());
        if (request.origin !== base) {
          attemptedExternal.push(request.hostname);
          return route.abort();
        }
        if (request.pathname === '/quiz-questions.json' && failQuestions > 0) {
          failQuestions--;
          return route.abort();
        }
        return route.continue();
      });
      return { page, errors, violations, attemptedExternal, failOnce: () => failQuestions++ };
    }
    const press = (p, id) => p.locator('#' + id).click();
    async function progress(p, i) {
      await p.locator('#progressCount').filter({ hasText: new RegExp('第\\s*' + i + '\\s*/') }).waitFor();
    }
    async function startPage(p) {
      assert.equal((await p.goto(base)).status(), 200);
      await p.locator('#rosterGrid .roster-item').first().waitFor({ state: 'attached' });
    }
    async function answer(p, from, to) {
      for (let i = from; i <= to; i++) {
        await progress(p, i);
        await p.locator('.answer-btn').first().click();
      }
    }

    const { page: p, errors, violations, attemptedExternal } = await context();
    await startPage(p);
    const pinned = await p.evaluate(() => [...document.querySelectorAll('script[src], link[href]')]
      .map(el => el.getAttribute('src') || el.getAttribute('href'))
      .filter(url => !/^https?:/.test(url) && /\.(?:js|css|json)(?:\?|$)/.test(url)));
    assert.ok(pinned.length >= 7 && pinned.every(url => /\?v=[0-9a-f]{10}$/.test(url)), pinned.join(', '));
    passes.push('code and data URLs are content-pinned against CDN version skew');
    const cutout = p.locator('#rosterGrid [data-code="KABU"] img');
    await cutout.scrollIntoViewIfNeeded();
    // The roster shows a small thumbnail of the cutout; the full cutout stays its fallback.
    await p.waitForFunction(() => document.querySelector('#rosterGrid [data-code="KABU"] img')?.dataset.originalImage?.includes("/cutouts/kabu-v1.webp"));
    assert.match(await cutout.getAttribute('src'), /\/images\/thumbs\/kabu-v1\.webp$/);
    const matte = await cutout.evaluate(async image => {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return {
        corner: ctx.getImageData(0, 0, 1, 1).data[3],
        center: ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data[3],
        blend: getComputedStyle(image).mixBlendMode
      };
    });
    assert.deepEqual(matte, { corner: 0, center: 255, blend: 'normal' });
    passes.push('roster thumbnails of the cutouts load with real transparent edges and opaque fill');
    assert.equal(await p.locator('#heroResume').isVisible(), false);
    const picker = p.locator('#companionPicker');
    const guide = p.locator('#quizCompanion');
    const companionResult = p.locator('#resultCompanion');
    if (!live) {
      const gallery = await p.locator('.island-album-grid img').all();
      assert.equal(gallery.length, 3);
      for (const image of gallery) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(el => el.decode());
        assert.match(await image.getAttribute('src'), /\.webp\?v=[0-9a-f]{10}$/);
      }
    }
    await picker.locator('label').filter({ hasText: '兔兔' }).click();
    assert.equal(await picker.locator('input:checked').inputValue(), 'USAG');
    await press(p, 'startButton');
    assert.equal(await guide.getAttribute('data-code'), 'USAG');
    const guideArt = guide.getByRole('img', { name: /兔兔/ });
    await guideArt.evaluate(el => el.decode());
    assert.match(await guideArt.getAttribute('src'), /\/images\/companions\/usagi-native-v2\.webp\?v=[0-9a-f]{10}$/);
    const { getQuestionPostcard } = require('../quiz-art.js');
    assert.equal(await guide.locator('#islandChapterLine').textContent(), getQuestionPostcard(1).line);
    assert.equal(await guide.locator('#islandSpeaker').textContent(), getQuestionPostcard(1).speaker);
    const postcardArt = guide.locator('#islandQuizProp img.is-ready');
    await postcardArt.waitFor();
    assert.equal(await postcardArt.getAttribute('src'), '/' + getQuestionPostcard(1).image);
    assert.equal(await p.locator('#backBtn').isVisible(), false);
    await answer(p, 1, 2);
    await progress(p, 3);
    await p.reload();
    await p.locator('#heroResume').waitFor();
    assert.equal((await p.locator('#resumeCount').textContent()).trim(), '2');
    assert.equal(await picker.locator('input:checked').inputValue(), 'USAG');
    await press(p, 'resumeContinue');
    await progress(p, 3);
    assert.equal(await guide.getAttribute('data-code'), 'USAG');
    assert.equal(await guide.locator('#islandChapterLine').textContent(), getQuestionPostcard(3).line);
    await p.evaluate(() => {
      const old = document.querySelectorAll('.answer-btn')[1];
      document.querySelector('#backBtn').click();
      old.click();
    });
    await progress(p, 2);
    const total = Number(/\/\s*(\d+)/.exec(await p.locator('#progressCount').textContent())[1]);
    assert.ok(total >= 8, 'question count ' + total);
    if (!live) {
      await answer(p, 2, 18);
      await progress(p, 19);
      const photo = p.locator('#questionPhoto');
      await photo.locator('summary').click();
      assert.equal(await photo.locator('img').evaluate(async el => {
        await el.decode();
        return el.naturalWidth;
      }), 720);
      assert.match(await photo.locator('figcaption').textContent(), /km30192002.*CC BY 4\.0/);
      await answer(p, 19, 20);
      await progress(p, 21);
      assert.equal(await photo.isVisible(), false);
      const art = p.locator('#questionArt');
      assert.equal(await art.getAttribute('data-scene'), 'market');
      await p.waitForFunction(() => getComputedStyle(document.querySelector('#questionArt')).backgroundImage.includes('/market.webp'));
      const background = await art.evaluate(el => getComputedStyle(el).backgroundImage);
      const sceneUrl = /url\("([^"]+)"\)/.exec(background)?.[1];
      assert.match(sceneUrl, /\/images\/scenes\/market\.webp\?v=[0-9a-f]{10}$/);
      assert.match((await fetch(sceneUrl)).headers.get('content-type'), /^image\/webp/);
      await p.evaluate(async url => {
        const image = new Image();
        image.src = url;
        await image.decode();
      }, sceneUrl);
      assert.equal(await art.locator('img').evaluate(el => getComputedStyle(el).animationName), 'none');
      assert.match(await p.locator('#questionSource:visible').getAttribute('href'), /231204$/);
      await press(p, 'backBtn');
      await progress(p, 20);
      assert.equal(await p.locator('#questionSource').isVisible(), false);
      await answer(p, 20, 20);
      passes.push('local scene art and credited photo decode, source links follow the question and reduced motion disables sticker animation');
    }
    await answer(p, live ? 2 : 21, total);
    await p.locator('#screenResult.active .result-name').waitFor();
    const own = (await p.locator('.result-name').first().textContent()).trim();
    assert.match(own, /^你是 \S/);
    assert.doesNotMatch(own, /暂未生成结果/);
    assert.equal(await p.locator('#axesList .axis').count(), 4);
    assert.match(await companionResult.textContent(), new RegExp('兔兔陪你答完了 ' + total + ' 题'));
    assert.ok(await companionResult.isVisible());
    assert.equal(new URL(p.url()).hash, '');
    passes.push('fresh attempt, resume, previous question and a full-length result with four axis meters');
    passes.push('a selected companion stays with the quiz across reload and appears on the personal result');
    await press(p, 'downloadButton');
    await p.locator('#posterImage[src^="blob:"]').waitFor();
    const [download] = await Promise.all([p.waitForEvent('download'), press(p, 'posterDownload')]);
    assert.match(download.suggestedFilename(), /^chti-[a-z]+\.png$/);
    assert.equal(await download.failure(), null);
    passes.push('completed quiz generates a PNG preview and downloads as a real file');
    const requested = own.includes('兔兔') ? 'CHII' : 'USAG';
    const expected = requested === 'CHII' ? '吉伊卡哇' : '兔兔';
    await p.goto(base + '/#share/' + requested);
    await p.locator('.result-name').filter({ hasText: expected }).waitFor();
    assert.equal(await p.locator('#deputyCard').isVisible(), false);
    assert.equal(await companionResult.isVisible(), false);
    assert.equal(await p.locator('#restartTop').isVisible(), false);
    await press(p, 'restartButton');
    await p.locator('#screenResult.active .result-name').filter({ hasText: own }).waitFor();
    assert.equal(await p.locator('#restartTop').isVisible(), true);
    passes.push('incoming friend preview is independent of the saved quiz');
    assert.equal((await p.goto(base + '/share/' + requested + '/')).status(), 200);
    await p.getByRole('link', { name: '我也测测' }).click();
    await p.locator('#screenResult.active .result-name').filter({ hasText: own }).waitFor();
    assert.equal(await p.locator('#deputyCard').isVisible(), true);
    const partial = (await context()).page;
    await startPage(partial);
    await press(partial, 'startButton');
    await progress(partial, 1);
    await partial.keyboard.press('1');
    await progress(partial, 2);
    await partial.evaluate(() => {
      for (const key of ['1', 'ArrowLeft']) {
        document.dispatchEvent(new KeyboardEvent('keydown', {key, repeat:true, bubbles:true, cancelable:true}));
      }
    });
    await progress(partial, 2);
    await partial.goto(base + '/#share/' + requested);
    await partial.getByRole('button', {name: '我也测测'}).waitFor();
    assert.equal(await partial.locator('#restartTop').isVisible(), false, 'legacy share must not expose a destructive reset');
    await press(partial, 'restartButton');
    await partial.locator('#heroResume').waitFor({state:'visible'});
    assert.equal((await partial.locator('#resumeCount').textContent()).trim(), '1');
    await partial.goto(base + '/share/' + requested + '/');
    await partial.getByRole('link', { name: '我也测测' }).click();
    await partial.locator('#heroResume').waitFor({state:'visible'});
    assert.equal((await partial.locator('#resumeCount').textContent()).trim(), '1');
    await press(partial, 'resumeContinue');
    await progress(partial, 2);
    passes.push('held answer shortcuts do not repeat and friend links preserve a partial quiz');
    await partial.close();

    const optional = (await context()).page;
    let releaseCutouts;
    const optionalPending = new Promise(r => { releaseCutouts = r; });
    await optional.route('**/image-cutouts.json*', async route => {
      await optionalPending;
      await route.abort();
    });
    try {
      await optional.goto(base, {waitUntil:'domcontentloaded'});
      await press(optional, 'startButton');
      await progress(optional, 1);
      passes.push('optional images cannot block starting the quiz');
    } finally {
      releaseCutouts();
      await optional.close();
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(violations, []);
    assert.ok(attemptedExternal.every(h => ['hm.baidu.com', 'www.googletagmanager.com'].includes(h)), attemptedExternal.join(', '));
    passes.push('static sharing CTA preserves the owner result and page code satisfies CSP');

    const retry = await context();
    retry.failOnce();
    await retry.page.goto(base);
    await retry.page.locator('#screenError.active').waitFor();
    await press(retry.page, 'errorRetry');
    await retry.page.locator('#screenHome.active').waitFor();
    await press(retry.page, 'startButton');
    await progress(retry.page, 1);
    assert.deepEqual(retry.errors, []);
    passes.push('a transient resource failure can be retried');

    const denied = await context({ prepare: () => {
      for (const key of ['getItem', 'setItem', 'removeItem']) {
        Object.defineProperty(Storage.prototype, key, { value() { throw new DOMException('Storage denied', 'SecurityError'); } });
      }
    } });
    await startPage(denied.page);
    await press(denied.page, 'startButton');
    await answer(denied.page, 1, 1);
    await progress(denied.page, 2);
    assert.deepEqual(denied.errors, []);
    passes.push('quiz works when local storage is disabled');

    const migration = await context({ prepare: () => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('chti-state-v2', JSON.stringify({
        version: 2, answers: [0, 1], currentQuestion: 900, scores: { ei: 1000 }
      }));
      localStorage.setItem('chti-state-v3', JSON.stringify({ version: 3, bank: '28:old', answers: [0, 1, 2] }));
    } });
    await startPage(migration.page);
    await migration.page.waitForFunction(() => localStorage.getItem('chti-state-v3') === null &&
      localStorage.getItem('chti-state-v2') === null);
    assert.equal(await migration.page.locator('#heroResume').isVisible(), false);
    await press(migration.page, 'startButton');
    await progress(migration.page, 1);
    assert.deepEqual(migration.errors, []);
    passes.push('saves from an older question bank are discarded instead of misapplied');

    const native = await context({ prepare: () => {
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', { value: () => Promise.reject(new DOMException('Unavailable', 'NotAllowedError')) });
    } });
    await native.page.goto(base + '/#share/USAG');
    await native.page.locator('#screenResult.active .result-name').waitFor();
    await press(native.page, 'downloadButton');
    await native.page.locator('#posterOutput:not([hidden])').waitFor();
    await press(native.page, 'posterShare');
    await native.page.locator('#copyFeedback').filter({ hasText: /请下载/ }).waitFor();
    assert.ok(await native.page.locator('#posterDownload').isVisible());
    const wx = await context({ userAgent: 'Mozilla/5.0 iPhone MicroMessenger/8.0' });
    await wx.page.goto(base + '/#share/USAG');
    await wx.page.locator('#screenResult.active .result-name').waitFor();
    await press(wx.page, 'downloadButton');
    await wx.page.locator('#posterImage[src^="data:image/png"]').waitFor();
    assert.equal(await wx.page.locator('#posterShare').isVisible(), false);
    assert.deepEqual(wx.errors, []);
    passes.push('denied native sharing preserves download; simulated WeChat shows a PNG to save');

    console.log(JSON.stringify({ live, passed: passes }, null, 2));
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
