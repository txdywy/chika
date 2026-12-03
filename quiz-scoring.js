/**
 * Chiikawa MBTI quiz 评分逻辑 (Node CLI)
 * 使用 scoring-core.js 共享模块，消除重复代码
 */

const SC = require('./scoring-core');
const questions = require('./quiz-questions.json').questions;
const characters = require('./quiz-characters.json').characters;

const { axisMax, styleMax } = SC.getQuestionMaxima(questions);

/* ===== convenience wrappers (bind axisMax/styleMax) ===== */
function computeScore(character, vector) {
  return SC.computeScore(character, vector, axisMax, styleMax);
}

function rankCharacters(vector) {
  return SC.rankCharacters(characters, vector, axisMax, styleMax);
}

function normalizeAxisScore(axis, vector) {
  return SC.normalizeAxisScore(axis, vector, axisMax);
}

function normalizeStyleScore(style, vector) {
  return SC.normalizeStyleScore(style, vector, styleMax);
}

function styleSnapshot(vector) {
  return SC.styleSnapshot(vector, styleMax);
}

/* ===== distribution verification ===== */
function summarizeDistribution(samples) {
  const total = Object.values(samples).reduce((sum, v) => sum + v, 0);
  const probs = Object.values(samples).filter(v => v > 0).map(v => v / total);
  const sorted = Object.entries(samples).sort((a, b) => b[1] - a[1]);
  const top1 = sorted[0]?.[1] / total || 0;
  const top2 = sorted[1]?.[1] / total || 0;
  const top3 = sorted.slice(0, 3).reduce((sum, [, v]) => sum + v, 0) / total || 0;
  const hhi = probs.reduce((sum, p) => sum + p * p, 0);
  const entropy = probs.reduce((sum, p) => sum - p * Math.log2(p), 0);

  return { top1, top3, margin: top1 - top2, hhi, entropy, effectiveRoles: Math.pow(2, entropy) };
}

function verifyDistribution(iterations = 100000, seed = 42) {
  const hitCount = {};
  characters.forEach(c => { hitCount[c.code] = 0; });

  let rng = seed;
  function rand() {
    rng = (Math.imul(rng, 1103515245) + 12345) >>> 0;
    return rng / 0x100000000;
  }

  for (let iter = 0; iter < iterations; iter++) {
    const vector = SC.emptyVector();
    for (const question of questions) {
      const pick = Math.floor(rand() * question.answers.length);
      const answer = question.answers[pick];
      for (const [key, value] of Object.entries(answer.scores || {})) {
        vector[key] = (vector[key] || 0) + value;
      }
    }
    const ranked = rankCharacters(vector);
    hitCount[ranked[0].character.code]++;
  }

  const stats = summarizeDistribution(hitCount);
  const fail = {
    top1: stats.top1 > 0.18,
    top3: stats.top3 > 0.5,
    hhi: stats.hhi > 0.1,
    entropy: stats.entropy < 3.85,
    effectiveRoles: stats.effectiveRoles < 11,
    margin: stats.margin > 0.06
  };

  console.log(`题目数: ${questions.length}`);
  console.log(`角色数: ${characters.length}`);
  console.log(`Top1 占比: ${(stats.top1 * 100).toFixed(2)}%`);
  console.log(`Top3 占比: ${(stats.top3 * 100).toFixed(2)}%`);
  console.log(`HHI: ${stats.hhi.toFixed(4)}`);
  console.log(`Entropy: ${stats.entropy.toFixed(3)} bits`);
  console.log(`Effective roles: ${stats.effectiveRoles.toFixed(2)}`);
  console.log(`Top1-Top2 margin: ${(stats.margin * 100).toFixed(2)}pp`);
  console.log('');

  Object.entries(hitCount)
    .sort((a, b) => b[1] - a[1])
    .forEach(([code, count]) => {
      const character = characters.find(e => e.code === code);
      console.log(`  ${character.name} (${character.mbti}): ${count}`);
    });

  const failedChecks = Object.entries(fail).filter(([, v]) => v).map(([k]) => k);
  if (failedChecks.length > 0) {
    console.log(`\n分布告警: ${failedChecks.join(', ')}`);
  } else {
    console.log('\n分布通过阈值校验。');
  }

  return failedChecks.length === 0;
}

if (require.main === module) {
  console.log('=== Chiikawa Quiz 分布验证 ===\n');
  const passed = verifyDistribution();
  process.exit(passed ? 0 : 1);
}

module.exports = {
  AXES: SC.AXES,
  STYLES: SC.STYLES,
  axisMax,
  styleMax,
  emptyVector: SC.emptyVector,
  computeScore,
  deriveMbti: SC.deriveMbti,
  normalizeAxisScore,
  normalizeStyleScore,
  rankCharacters,
  styleSnapshot,
  summarizeDistribution,
  verifyDistribution
};
