'use strict';
const assert = require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname, '..');
const dist=path.join(root,'dist');
const base='https://deck.test';
const c=require('../quiz-characters.json').characters, q=require('../quiz-questions.json').questions;
const SC=require('../scoring-core.js'), vec=SC.emptyVector();
for(const {answers:[a]} of q)for(const [k,v] of Object.entries(a.scores))vec[k]+=v;
const {axisMax,styleMax}=SC.getQuestionMaxima(q);
const expected=SC.rankCharacters(c,vec,axisMax,styleMax)[0].character.name;
const inventory=require('../quiz-stickers-v1.json');
const dialogue=require('../quiz-art.js').postcards;
const dialogueAllowed=new Set(dialogue.map(c=>'/'+c.image));
const allowed=new Set(inventory.stickers.map(x=>'/'+x.image));
assert.ok(allowed.size >= q.length, 'not enough real art for a unique attempt');
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHTI_CHROMIUM || undefined});try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let requestedDialogue=[], failDialogue=true, curated=[], failNext=false, failManifest=false, missing='', failed=false;
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!==base)return r.abort();
  const n=decodeURIComponent(u.pathname);
  if(n==='/quiz-stickers-v1.json')return failManifest?r.abort():r.fulfill({json:inventory});
  if (n.startsWith('/images/quiz-dialogue-v2/')) {
    assert.ok(dialogueAllowed.has(n), n);
    requestedDialogue.push(n);
    if (failDialogue && n.endsWith('/q01.webp')) return r.fulfill({status:404,body:'not found'});
  }
  if(n.startsWith('/images/quiz-stickers/')){
    assert.ok(allowed.has(n),n);curated.push(n);
    if(failNext&&!failed){failed=true;missing=n;return r.fulfill({status:404,body:'not found'});}
    return r.fulfill({path:path.join(dist,'.'+n),contentType:'image/webp'});
  }
  const file=path.join(root, 'dist', '.'+n+(n.endsWith('/')?'index.html':''));
  return fs.existsSync(file)?r.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream'}):r.abort();
 });
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const slot=()=>p.locator('#questionArt').getAttribute('data-art-slot');
 const progress=n=>p.locator('#progressCount').filter({hasText:new RegExp('第 *'+n+' */')}).waitFor();
 const decode=()=>p.waitForFunction(()=>document.querySelector('#questionArt img')?.naturalWidth>0);
 const readSaved=()=>p.evaluate(()=>Object.values(localStorage).map(s=>{try{return JSON.parse(s)}catch{return null}}).find(x=>x?.artPlan));
 await p.goto(base);await p.waitForFunction(()=>!document.querySelector('#startButton').disabled);assert.deepEqual(curated,[]);assert.deepEqual(requestedDialogue,[]);
 failNext=true;await p.locator('#startButton').click();await progress(1);await decode();
 await p.waitForFunction(()=>!document.querySelector('#islandQuizProp img'));
 assert.equal(await p.locator('#islandChapterLine').textContent(),dialogue[0].line);
 failDialogue=false;
 const first=await slot();assert.match(first,/^s:/);assert.ok(missing.endsWith(first.slice(2)+'.webp'));assert.equal(curated.length,1);
 assert.ok(!(await p.locator('#questionArt img').getAttribute('src')).includes('quiz-stickers'));
 const order=(await readSaved()).artPlan.ids;assert.equal(order.length,24);assert.equal(new Set(order).size,24);
 await p.locator('.answer-btn').first().click();await progress(2);await decode();assert.equal(await slot(),order[1]);
 await p.locator('#backBtn').click();await progress(1);assert.equal(await slot(),first);
 assert.equal(await p.locator('#islandChapterLine').textContent(),dialogue[0].line);
 await p.locator('.answer-btn').first().click();await progress(2);
 failManifest=true;await p.reload();await p.locator('#resumeContinue').click();await progress(2);await decode();assert.equal(await slot(),order[1]);
 assert.deepEqual((await readSaved()).artPlan.ids,order);
 const playDialogue=new Set();
 for(let n=2;n<=24;n++){
   await progress(n);await decode();assert.equal(await slot(),order[n-1]);
   const card=dialogue[n-1];
   assert.equal(await p.locator('#islandChapterLine').textContent(),card.line);
   const right=p.locator('#islandQuizProp img.is-ready');
   await right.waitFor();
   assert.equal(await right.getAttribute('src'),'/'+card.image);
   playDialogue.add(await right.getAttribute('src'));
   await p.locator('.answer-btn').first().click();
 }
 assert.equal(playDialogue.size,23);
 assert.equal(new Set(requestedDialogue).size,24);
 await p.locator('#screenResult.active #resultName').waitFor();assert.match(await p.locator('#resultName').textContent(),new RegExp(expected));
 const keepsake=p.locator('.island-result-stamp.is-custom-keepsake img');
 await keepsake.waitFor();
 const keepsakePath=await keepsake.getAttribute('src');
 assert.ok(order.includes('s:'+path.basename(keepsakePath,'.webp')));
 assert.equal(new Set(curated).size,24);
 failManifest=false;await p.reload();await p.locator('#screenResult.active #resultName').waitFor();
 await keepsake.waitFor();assert.equal(await keepsake.getAttribute('src'),keepsakePath);
 await p.locator('#restartButton').click();await progress(1);const next=await slot();assert.match(next,/^s:/);assert.notEqual(next,first);
 assert.deepEqual(errors,[]);
 await p.close();
 const missingP=await b.newPage();
 await missingP.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==base)return r.abort();
    const n=decodeURIComponent(u.pathname);
    if(n==='/quiz-stickers-v1.json')return r.abort();
    const file=path.join(root, 'dist', '.'+n+(n.endsWith('/')?'index.html':''));
    return fs.existsSync(file)?r.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream'}):r.abort();
 });
 await missingP.goto(base);await missingP.locator('#startButton').click();assert.match(await missingP.locator('#questionArt').getAttribute('data-art-slot'),/^r:/);
 console.log(JSON.stringify({realArtworkCount:allowed.size,distinctPlayed:24,networkBeforeFirst:0,image404Fallback:true,manifestOfflineRestored:true,nextAttemptChanged:true,resultKeepsakeStable:true,missingManifestUsesRole:true,score:expected}));
 }finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});

