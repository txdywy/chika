/**
 * scoring-core.js — Shared scoring logic for CHTI (Chiikawa MBTI Quiz)
 * UMD format: works in browser (global ScoringCore) and Node (require/import).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ScoringCore = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var AXES = ['ei', 'sn', 'tf', 'jp'];
  var STYLES = ['warmth', 'weirdness', 'showmanship', 'discipline', 'edge', 'softness'];
  var SCORE_KEYS = AXES.concat(STYLES);
  // v5: nearest-prototype matching. Distances are squared and normalized to 0..1;
  // each character carries a calibrated log-prior so the population spreads evenly.
  var AXIS_GAIN = 1.6;      // answers are noisy; stretch the measured lean toward the poles
  var PRIMARY_WEIGHT = 1;   // weight of the four MBTI axes
  var STYLE_WEIGHT = 2;     // weight of the relative style profile
  var TAU = 0.1;            // temperature of the likelihood
  var DISPLAY_OFFSET = 3;   // maps the ranking key to a friendly 0..1 similarity
  var DISPLAY_SCALE = 1.1;

  function emptyVector() {
    var v = {};
    for (var i = 0; i < SCORE_KEYS.length; i++) v[SCORE_KEYS[i]] = 0;
    return v;
  }

  function getQuestionMaxima(questions) {
    var axisMax = {};
    var styleMax = {};
    for (var i = 0; i < AXES.length; i++) axisMax[AXES[i]] = 0;
    for (var i = 0; i < STYLES.length; i++) styleMax[STYLES[i]] = 0;

    for (var q = 0; q < questions.length; q++) {
      var question = questions[q];
      for (var a = 0; a < AXES.length; a++) {
        var axis = AXES[a];
        var localMax = 0;
        for (var ans = 0; ans < question.answers.length; ans++) {
          var val = Math.abs((question.answers[ans].scores && question.answers[ans].scores[axis]) || 0);
          if (val > localMax) localMax = val;
        }
        axisMax[axis] += localMax;
      }
      for (var s = 0; s < STYLES.length; s++) {
        var style = STYLES[s];
        var localMax = 0;
        for (var ans = 0; ans < question.answers.length; ans++) {
          var val = (question.answers[ans].scores && question.answers[ans].scores[style]) || 0;
          if (val > localMax) localMax = val;
        }
        styleMax[style] += localMax;
      }
    }
    return { axisMax: axisMax, styleMax: styleMax };
  }

  function clamp01(value) {
    return Math.max(0, Math.min(1, value));
  }

  function normalizeAxisScore(axis, vector, axisMax) {
    var max = axisMax[axis] || 1;
    return Math.max(-1, Math.min(1, (vector[axis] || 0) / max));
  }

  function normalizeStyleScore(style, vector, styleMax) {
    var max = styleMax[style] || 1;
    return clamp01((vector[style] || 0) / max);
  }

  function axisPole(axis, mbti) {
    var index = AXES.indexOf(axis);
    var letter = mbti[index];
    return 'ENTJ'.indexOf(letter) !== -1 ? 1 : -1;
  }

  function profileValue(character, axis) {
    return (character.profile && character.profile[axis] != null)
      ? character.profile[axis]
      : axisPole(axis, character.mbti) * 0.8;
  }

  function axisDistance(character, vector, axisMax) {
    var sum = 0;
    for (var i = 0; i < AXES.length; i++) {
      var axis = AXES[i];
      var user = Math.max(-1, Math.min(1, normalizeAxisScore(axis, vector, axisMax) * AXIS_GAIN));
      var diff = user - profileValue(character, axis);
      sum += diff * diff;
    }
    return sum / (4 * AXES.length);
  }

  function styleDistance(character, vector, styleMax) {
    var user = [];
    var role = [];
    var userMean = 0;
    var roleMean = 0;
    for (var i = 0; i < STYLES.length; i++) {
      user.push(normalizeStyleScore(STYLES[i], vector, styleMax));
      role.push((character.styleProfile && character.styleProfile[STYLES[i]]) || 0);
      userMean += user[i] / STYLES.length;
      roleMean += role[i] / STYLES.length;
    }
    var sum = 0;
    for (var i = 0; i < STYLES.length; i++) {
      var diff = (user[i] - userMean) - (role[i] - roleMean);
      sum += diff * diff;
    }
    return sum / STYLES.length;
  }

  function distance(character, vector, axisMax, styleMax) {
    var axis = axisDistance(character, vector, axisMax);
    var style = styleDistance(character, vector, styleMax);
    return { axis: axis, style: style, total: PRIMARY_WEIGHT * axis + STYLE_WEIGHT * style };
  }

  // Kept for callers that want 0..1 closeness per part.
  function axisSimilarity(character, vector, axisMax) {
    return 1 - axisDistance(character, vector, axisMax);
  }

  function styleSimilarity(character, vector, styleMax) {
    return clamp01(1 - styleDistance(character, vector, styleMax) * 4);
  }

  function computeScore(character, vector, axisMax, styleMax) {
    var d = distance(character, vector, axisMax, styleMax);
    var key = -d.total / TAU + (Number(character.calibration) || 0);
    return {
      key: key,
      score: 1 / (1 + Math.exp(-(key + DISPLAY_OFFSET) / DISPLAY_SCALE)),
      primary: 1 - d.axis,
      style: clamp01(1 - d.style * 4)
    };
  }

  function rankCharacters(characters, vector, axisMax, styleMax) {
    var results = [];
    for (var i = 0; i < characters.length; i++) {
      var r = computeScore(characters[i], vector, axisMax, styleMax);
      results.push({
        character: characters[i],
        key: r.key,
        score: r.score,
        primary: r.primary,
        style: r.style
      });
    }
    results.sort(function (a, b) { return b.key - a.key; });
    return results;
  }

  // An exactly balanced axis borrows the letter of `fallback` (e.g. the matched character).
  function deriveMbti(vector, fallback) {
    var poles = [['E', 'I'], ['N', 'S'], ['T', 'F'], ['J', 'P']];
    var out = '';
    for (var i = 0; i < AXES.length; i++) {
      var value = vector[AXES[i]] || 0;
      if (value > 0) out += poles[i][0];
      else if (value < 0) out += poles[i][1];
      else out += (fallback && poles[i].indexOf(fallback[i]) !== -1) ? fallback[i] : poles[i][0];
    }
    return out;
  }

  function styleSnapshot(vector, styleMax) {
    var pairs = [];
    for (var i = 0; i < STYLES.length; i++) {
      pairs.push([STYLES[i], normalizeStyleScore(STYLES[i], vector, styleMax)]);
    }
    pairs.sort(function (a, b) { return b[1] - a[1]; });
    return pairs;
  }

  return {
    AXES: AXES,
    STYLES: STYLES,
    SCORE_KEYS: SCORE_KEYS,
    PRIMARY_WEIGHT: PRIMARY_WEIGHT,
    STYLE_WEIGHT: STYLE_WEIGHT,
    AXIS_GAIN: AXIS_GAIN,
    TAU: TAU,
    distance: distance,
    emptyVector: emptyVector,
    getQuestionMaxima: getQuestionMaxima,
    clamp01: clamp01,
    normalizeAxisScore: normalizeAxisScore,
    normalizeStyleScore: normalizeStyleScore,
    axisPole: axisPole,
    axisSimilarity: axisSimilarity,
    styleSimilarity: styleSimilarity,
    computeScore: computeScore,
    rankCharacters: rankCharacters,
    deriveMbti: deriveMbti,
    styleSnapshot: styleSnapshot
  };
}));
