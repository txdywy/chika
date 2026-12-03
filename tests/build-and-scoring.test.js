const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SC = require('../scoring-core');
const { stampRelease } = require('../sync-release-meta');
const { questions } = require('../quiz-questions.json');
const { characters } = require('../quiz-characters.json');
const images = require('../image-map.json');

test('release metadata reports Beijing time and can be generated twice', () => {
  const source = '<strong id="releaseVersion">old</strong><time id="releasePublished" datetime="">old</time>';
  const updated = stampRelease(source, '2026-12-02T16:45:14-05:00');
  assert.match(updated, /v2026\.12\.03\.0545/);
  assert.match(updated, /2026-12-03T05:45:14\+08:00/);
  assert.match(updated, /2026-12-03 05:45（中国时间）/);
  assert.equal(stampRelease(updated, '2026-12-02T16:45:14-05:00'), updated);
});

test('quiz question IDs, answer scores and character profiles are valid', () => {
  assert.equal(questions.length, 24);
  for (const axis of SC.AXES) assert.equal(questions.filter(q => q.axis === axis).length, 5, axis);
  assert.equal(characters.length, 22);
  const allKeys = new Set(SC.SCORE_KEYS);
  const ids = new Set();
  for (const question of questions) {
    assert.ok(question.id != null && question.title);
    assert.ok(!ids.has(question.id));
    ids.add(question.id);
    assert.ok(question.answers.length >= 2);
    for (const answer of question.answers) {
      assert.ok(answer.text);
      for (const [key, value] of Object.entries(answer.scores)) {
        assert.ok(allKeys.has(key) && Number.isFinite(value), key);
        if (SC.STYLES.includes(key)) assert.ok(value >= 0);
      }
    }
    if (SC.AXES.includes(question.axis)) {
      const poles = question.answers.map(answer => answer.scores[question.axis]).sort((a, b) => a - b);
      assert.deepEqual(poles, [-2, -1, 1, 2], 'balanced poles in question ' + question.id);
    }
  }
  const strongestFirst = questions.filter(q => SC.AXES.includes(q.axis) && q.answers[0].scores[q.axis] === 2).length;
  assert.ok(strongestFirst < 10, 'answer order must be mixed');
  const codes = new Set();
  for (const character of characters) {
    const code = character.code;
    assert.match(code, /^[A-Z]{4}$/);
    assert.ok(!codes.has(code));
    codes.add(code);
    assert.match(character.mbti, /^[EI][SN][TF][JP]$/);
    for (const key of SC.AXES) assert.ok(Number.isFinite(character.profile[key]) && Math.abs(character.profile[key]) <= 1);
    for (const key of SC.STYLES) assert.ok(Number.isFinite(character.styleProfile[key]) &&
      character.styleProfile[key] >= 0 && character.styleProfile[key] <= 1);
    assert.ok(images[code].startsWith('images/'));
    assert.ok(fs.statSync(path.join(__dirname, '..', images[code])).size > 0);
  }
  assert.deepEqual(Object.keys(images).sort(), [...codes].sort());
});

test('all-first answers rank every role with finite descending scores', () => {
  const vector = SC.emptyVector();
  for (const question of questions) {
    for (const [key, score] of Object.entries(question.answers[0].scores)) vector[key] += score;
  }
  const { axisMax, styleMax } = SC.getQuestionMaxima(questions);
  const ranked = SC.rankCharacters(characters, vector, axisMax, styleMax);
  assert.equal(ranked.length, characters.length);
  assert.ok(ranked.every(({ score }, i) => score >= 0 && score <= 1 && (!i || score <= ranked[i - 1].score)));
});

test('consistent answers recover the matching character', () => {
  const { axisMax, styleMax } = SC.getQuestionMaxima(questions);
  const pick = (target) => {
    const vector = SC.emptyVector();
    for (const question of questions) {
      let best = question.answers[0];
      let bestFit = -Infinity;
      for (const answer of question.answers) {
        let fit = 0;
        for (const axis of SC.AXES) fit += (answer.scores[axis] || 0) * target.profile[axis];
        for (const style of SC.STYLES) fit += (answer.scores[style] || 0) * (target.styleProfile[style] - 0.5);
        if (fit > bestFit) { bestFit = fit; best = answer; }
      }
      for (const [key, score] of Object.entries(best.scores)) vector[key] += score;
    }
    return SC.rankCharacters(characters, vector, axisMax, styleMax);
  };
  const hits = characters.filter(c => pick(c).slice(0, 3).some(r => r.character.code === c.code));
  assert.ok(hits.length >= 20, 'top-3 hits: ' + hits.length);
  const chii = pick(characters.find(c => c.code === 'CHII'));
  assert.equal(chii[0].character.code, 'CHII');
  assert.ok(chii[0].score > 0.6 && chii[0].score < 1);
});
