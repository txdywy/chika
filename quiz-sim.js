'use strict';
/**
 * quiz-sim.js — deterministic simulated respondents for calibration and validation.
 * A respondent has a latent position on the four axes (-1..1) and six styles (0..1)
 * and picks each answer with probability ∝ exp(beta · fit(answer, latent)).
 */
const SC = require('./scoring-core');

const { AXES, STYLES, SCORE_KEYS } = SC;

function makeRng(seed) {
  let s = seed >>> 0;
  return function rand() {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function gaussian(rand) {
  return Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function emptyVector() {
  const v = {};
  for (const key of SCORE_KEYS) v[key] = 0;
  return v;
}

function chooseAnswer(question, latent, rand, beta = 2) {
  const weights = question.answers.map(answer => {
    let fit = 0;
    for (const axis of AXES) fit += (answer.scores[axis] || 0) * latent[axis] / 2;
    for (const style of STYLES) fit += 1.2 * (answer.scores[style] || 0) * (latent[style] - 0.5);
    return Math.exp(beta * fit);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let needle = rand() * total;
  for (let i = 0; i < weights.length - 1; i++) {
    needle -= weights[i];
    if (needle <= 0) return i;
  }
  return weights.length - 1;
}

function respond(questions, latent, rand, beta) {
  const vector = emptyVector();
  for (const question of questions) {
    const answer = question.answers[chooseAnswer(question, latent, rand, beta)];
    for (const [key, value] of Object.entries(answer.scores)) vector[key] += value;
  }
  return vector;
}

function randomLatent(rand) {
  const latent = {};
  for (const axis of AXES) latent[axis] = rand() * 2 - 1;
  for (const style of STYLES) latent[style] = rand();
  return latent;
}

function characterLatent(character, rand, axisNoise = 0.35, styleNoise = 0.15) {
  const latent = {};
  for (const axis of AXES) latent[axis] = clamp(character.profile[axis] + axisNoise * gaussian(rand), -1, 1);
  for (const style of STYLES) latent[style] = clamp(character.styleProfile[style] + styleNoise * gaussian(rand), 0, 1);
  return latent;
}

/**
 * Per-character log-prior offsets so a broad population of respondents is spread
 * evenly across characters instead of collapsing onto "central" profiles.
 */
function calibrate(questions, characters, { samples = 8000, iterations = 120, step = 0.2, seed = 99 } = {}) {
  const { axisMax, styleMax } = SC.getQuestionMaxima(questions);
  const rand = makeRng(seed);
  const population = [];
  for (let i = 0; i < samples; i++) population.push(respond(questions, randomLatent(rand), rand));
  const distances = population.map(vector =>
    characters.map(character => SC.distance(character, vector, axisMax, styleMax).total));
  const bias = characters.map(() => 0);
  for (let it = 0; it < iterations; it++) {
    const counts = characters.map(() => 1);
    for (const row of distances) {
      let best = 0;
      let bestKey = -Infinity;
      for (let c = 0; c < row.length; c++) {
        const key = -row[c] / SC.TAU + bias[c];
        if (key > bestKey) { bestKey = key; best = c; }
      }
      counts[best]++;
    }
    const total = population.length + characters.length;
    for (let c = 0; c < bias.length; c++) bias[c] -= step * Math.log(counts[c] / total * characters.length);
    const mean = bias.reduce((a, b) => a + b, 0) / bias.length;
    for (let c = 0; c < bias.length; c++) bias[c] -= mean;
  }
  return Object.fromEntries(characters.map((character, c) => [character.code, Number(bias[c].toFixed(3))]));
}

/** How often a respondent modelled on a character gets that character back. */
function recovery(questions, characters, { perCharacter = 200, seed = 7 } = {}) {
  const { axisMax, styleMax } = SC.getQuestionMaxima(questions);
  const rand = makeRng(seed);
  const perRole = {};
  let top1 = 0;
  let top3 = 0;
  for (const character of characters) {
    let hits = 0;
    for (let n = 0; n < perCharacter; n++) {
      const vector = respond(questions, characterLatent(character, rand), rand);
      const ranked = SC.rankCharacters(characters, vector, axisMax, styleMax);
      const index = ranked.findIndex(entry => entry.character.code === character.code);
      if (index === 0) { top1++; hits++; }
      if (index < 3) top3++;
    }
    perRole[character.code] = Number((hits / perCharacter).toFixed(3));
  }
  const total = characters.length * perCharacter;
  return { top1: top1 / total, top3: top3 / total, perRole };
}

module.exports = { makeRng, respond, randomLatent, characterLatent, calibrate, recovery };
