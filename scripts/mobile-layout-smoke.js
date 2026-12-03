'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const root = path.resolve(process.env.CHTI_SITE || path.join(__dirname, '..', 'dist'));
const base = 'https://chika-test.local';
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'};
const baseline = process.argv.includes('--baseline');
const sizes = [
  [320, 568, 1], [390, 844, 1], [430, 932, 1], [844, 390, 1], [768, 1024, 1],
  [280, 600, 1], [320, 640, 1.5], [390, 844, 1.5],
];
const errors = [];

async function capture(page, name, engine, width, textScale) {
  const report = await page.evaluate(() => {
    const de = document.documentElement;
    const x = window.scrollX;
    window.scrollTo(5000, window.scrollY);
    const scrollX = window.scrollX;
    if (scrollX !== x) window.scrollTo(x, window.scrollY);
    const outside = [...document.querySelectorAll('body *')].filter(e => !e.closest('[hidden]')).map(e => {
      const r = e.getBoundingClientRect();
      return [e.tagName, e.id, typeof e.className === 'string' ? e.className : '', Math.round(r.left), Math.round(r.right), r.width];
    }).filter(([, , , left, right, width]) => width > 1 && (left < -1 || right > de.clientWidth + 1));
    return { width: de.clientWidth, scroll: Math.max(de.scrollWidth, document.body.scrollWidth), scrollX, outside: outside.slice(0, 8),
      touch: getComputedStyle(de).touchAction, xOverscroll: getComputedStyle(de).overscrollBehaviorX };
  });
  const label = `${engine}-${name}-${width}-${textScale}`;
  const invalid = report.scroll > report.width + 1 || report.scrollX !== 0 || report.outside.length;
  if (invalid) { errors.push({label,...report}); if (baseline) console.log('overflow '+JSON.stringify({label,...report})); }
  if (process.env.CHTI_CAPTURE && width === 320) {
    await page.screenshot({path: path.join(process.env.CHTI_CAPTURE, label+'.png'), animations:'disabled'});
  }
  return report;
}

async function run(browser, engine, width, height, scale) {
  const page = await browser.newPage({viewport:{width,height}, isMobile:true, hasTouch:true, deviceScaleFactor:2, reducedMotion:'reduce'});
  const result = name => capture(page, name, engine, width, scale);
  await page.route(/^https?:\/\//, route => {
    const u = new URL(route.request().url());
    if (u.origin !== base) return route.abort();
    const pathname = decodeURIComponent(u.pathname);
    const file = path.resolve(root, '.'+pathname, pathname.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root+path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile()) return route.abort();
    return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
  });
  if (scale > 1) await page.addInitScript(factor => document.addEventListener('DOMContentLoaded', () => {
    const style = document.documentElement.style;
    style.fontSize = (factor * 100) + '%';
    for (const size of [12, 13, 15, 17, 20, 24, 32, 44]) style.setProperty('--fs-' + size, (factor * size) + 'px');
  }), scale);
  async function home() {
    await page.goto(base+'/');
    await page.waitForFunction(()=>!document.querySelector('#startButton').disabled);
  }
  try {
    await home();
    const bounds = await result('home');
    if (!baseline) {
      assert.equal(bounds.xOverscroll, 'none', 'mobile horizontal overscroll');
      assert.equal(await page.locator('.island-home-shell').getAttribute('data-island-prop'), 'film-hachiware');
      assert.equal(await page.locator('.island-home-boat').getAttribute('data-island-prop'), 'film-usagi');
      assert.notEqual(bounds.touch, 'none', 'root must preserve pinch zoom');
      const viewport = await page.locator('meta[name=viewport]').getAttribute('content');
      assert.doesNotMatch(viewport, /user-scalable|maximum-scale/);
    }
    if (!baseline && engine === 'chromium' && width === 390 && scale === 1) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});
      await page.waitForFunction(()=>visualViewport.scale > 1.5);
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:150,y:280,id:2}]});
      for (const x of [135,115,95,75,55]) {
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:280,id:2}]});
        await page.waitForTimeout(20);
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForFunction(()=>visualViewport.offsetLeft > 5, undefined, {timeout:2500});
      await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
      await page.waitForFunction(()=>visualViewport.scale === 1 && window.scrollX === 0 && Math.abs(visualViewport.offsetLeft)<1);
    }
    await page.locator('.roster-item').first().click();
    await result('detail');
    await page.locator('#detailBack').click();
    await page.locator('#startButton').click();
    if (width === 390 && scale === 1) {
      await page.setViewportSize({width:844,height:390});
      await result('rotatedQuiz');
      await page.setViewportSize({width,height});
      await result('restoredQuiz');
    }
    for(let n=1;n<=24;n++){
      await page.waitForFunction(i=>document.querySelector('#questionIndex').textContent==='Q'+String(i).padStart(2,'0'), n);
      if (!baseline) {
        await page.waitForFunction(() => document.querySelector('#islandQuizProp img.is-ready')?.naturalWidth === 184);
        const layout = await page.locator('.quiz-companion').evaluate(el => {
          const bubble = el.querySelector('.progress-tip').getBoundingClientRect();
          const sticker = el.querySelector('.island-quiz-slot').getBoundingClientRect();
          const title = document.querySelector('.q-card').getBoundingClientRect();
          return bubble.width > 0 && bubble.right < sticker.left && sticker.right <= document.documentElement.clientWidth &&
            bubble.bottom <= title.top && sticker.bottom <= title.top;
        });
        assert.ok(layout, 'the postcard belongs between progress and question: ' + n);
      }
      if([1,7,13,19,24].includes(n)) {
        await result('quiz'+n);
        if(n===19){
          await page.locator('#questionPhoto summary').click();
          await result('photo');
        }
      }
      await page.locator('.answer-btn').last().click();
    }
    await page.locator('#screenResult.active #resultName').waitFor();
    await result('result');
    if (!baseline && width < 360) {
      const artWidth = await page.locator('#resultCard .art').evaluate(el=>el.getBoundingClientRect().width);
      assert.ok(artWidth >= 64 && artWidth <= 82, 'compact result art should leave space for its text');
    }
    await page.locator('#shareCopy').focus();
    await result('copy');
    assert.ok(await page.locator('#shareCopy').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
    await page.locator('#downloadButton').first().click({timeout:4000});
    await page.waitForFunction(()=>document.querySelector('#posterImage').naturalWidth === 1080, undefined, {timeout:12000});
    await result('poster');
    for(const route of ['/characters/','/characters/HACH/','/share/USAG/','/asset-preview/','/404.html']){
      await page.goto(base+route);
      await result(route.replaceAll('/','').replace('.html',''));
    }
    console.log(`${engine} ${width}x${height} @${scale}: 24 questions and 5 static routes`);
  } finally { await page.close(); }
}
(async()=>{
  const engines = (process.env.CHTI_MOBILE_ENGINES || 'chromium,webkit').split(',');
  for(const engine of engines){
    const b=await (engine==='chromium'?chromium:webkit).launch({executablePath:engine==='chromium'?process.env.CHTI_CHROMIUM:process.env.CHTI_WEBKIT});
    try{
      for(const [width,height,scale] of sizes) await run(b,engine,width,height,scale);
    }finally{ await b.close(); }
  }
  if(errors.length && !baseline) console.log(JSON.stringify(errors,null,2));
  if(!baseline) assert.deepEqual(errors,[]);
})().catch(e=>{console.error(e);process.exitCode=1;});
