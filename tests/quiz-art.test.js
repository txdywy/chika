'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createArtSequence, getIslandChapter} = require('../quiz-art');
const map = require('../image-map.json');
const {characters} = require('../quiz-characters.json');
const {questions} = require('../quiz-questions.json');
const roster = characters.map(({code}) => ({code, image: map[code]}));

test('one whole randomized art deck before a cycle; first of next cycle never repeats', () => {
  for (let seed = 0; seed < 100; seed++) {
    const result = createArtSequence(roster, questions.length, seed).map(x => x.code);
    assert.equal(result.length, questions.length);
    assert.equal(new Set(result.slice(0, roster.length)).size, roster.length);
    assert.ok(result.every((x, i) => i === 0 || x !== result[i - 1]));
  }
});

test('the attempt seed reproduces question art, including after going back and reloading', () => {
  const sequence = seed => createArtSequence(roster, questions.length, seed).map(x => x.code);
  assert.deepEqual(sequence(0), sequence(0));
  assert.notDeepEqual(sequence(0), sequence(1));
});

test('missing and repeated images leave a usable decorative pool', () => {
  const a = roster[0];
  assert.deepEqual(createArtSequence([{code: 'NONE', image: ''}], 2, 0), []);
  assert.deepEqual(createArtSequence([a, {...a, code: 'COPY'}], 3, 0), [a, a, a]);
});


test('the 24 shipped questions visit four island postcards without changing the bank', () => {
  const sequence = questions.map((_, index) => getIslandChapter(index, questions.length).prop);
  assert.deepEqual(sequence, ['film-chiikawa', 'wave', 'film-hachiware', 'film-cave-boat'].flatMap(prop => Array(6).fill(prop)));
  assert.equal(getIslandChapter(11, 24).key, 'shore');
  assert.equal(getIslandChapter(12, 24).key, 'reef');
  assert.equal(getIslandChapter(-1, 24).key, 'dock');
  assert.equal(getIslandChapter(24, 24).key, 'starlight');
});

test('curated deck keeps 24 artworks unique, stable and different on a new attempt', () => {
  const art = require('../quiz-art');
  const raw = Array.from({length: 40}, (_, n) => {
    const id = 'poster-' + n;
    return {id, image: art.stickerPath(id)};
  });
  const inventory = art.normalizeStickerManifest({version: 1, stickers: raw});
  const roles = art.createArtSequence(roster, 24, 1234);
  const first = art.createStickerPlan(inventory, roles, 24, 1234);
  assert.equal(new Set(first.ids).size, 24);
  assert.ok(first.ids.every(id => id.startsWith('s:')));
  assert.deepEqual(art.createStickerPlan(inventory, roles, 24, 1234), first);
  assert.deepEqual(art.restoreStickerPlan(JSON.parse(JSON.stringify(first)), 24, roster), first);
  const next = art.createStickerPlan(inventory, roles, 24, 7654, first.ids[0]);
  assert.notDeepEqual(first.ids, next.ids);
  assert.notEqual(first.ids[0], next.ids[0]);
  const sameSeed = art.createStickerPlan(inventory, roles, 24, 1234, first.ids[0]);
  assert.notEqual(first.ids[0], sameSeed.ids[0]);
  assert.equal(new Set(sameSeed.ids).size, 24);
});

test('small, absent and invalid manifests preserve deterministic role art', () => {
  const art = require('../quiz-art');
  const a = {id:'first',image:'images/quiz-stickers/first.webp'};
  const b = {id:'second',image:'images/quiz-stickers/second.webp'};
  const v = art.normalizeStickerManifest({version:1,stickers:[a,a,b,
    {id:'third',image:'https://example.test/third.webp'},
    {id:'../../escape',image:'images/quiz-stickers/../../escape.webp'}, null]});
  assert.deepEqual(v,[a,b]);
  assert.deepEqual(art.normalizeStickerManifest({version:2,stickers:[a]}), []);
  const roles = art.createArtSequence(roster, 24, 200);
  const fallback = art.createStickerPlan([], roles, 24, 200);
  assert.deepEqual(fallback.ids, roles.map(role => 'r:' + role.code));
  const hybrid = art.createStickerPlan(v, roles, 24, 200);
  assert.equal(new Set(hybrid.ids).size, 24);
  assert.equal(hybrid.ids.filter(id => id.startsWith('s:')).length, 2);
  assert.equal(art.restoreStickerPlan({version:1,ids:Array(24).fill('s:first')},24,roster),null);
  assert.equal(art.restoreStickerPlan({version:1,ids:Array(24).fill('r:ABCD')},24,roster),null);
});

test('every question has unique dialogue and an independent cutout', () => {
  const art = require('../quiz-art');
  const cards = questions.map(q => art.getQuestionPostcard(q.id));
  const stickerImages = new Set(require('../quiz-stickers-v1.json').stickers.map(s => s.image));
  assert.equal(art.postcards.length, questions.length);
  assert.equal(new Set(cards.map(c => c.line)).size, questions.length);
  assert.equal(new Set(cards.map(c => c.image)).size, questions.length);
  assert.ok(cards.every((c, i) => c.speaker && c.id === questions[i].id &&
    !stickerImages.has(c.image) && c.image.startsWith('images/quiz-dialogue-v1/')));
  assert.equal(art.getQuestionPostcard(-1), undefined);
});
