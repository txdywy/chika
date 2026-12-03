'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createArtSequence} = require('../quiz-art');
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
