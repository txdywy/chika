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
  var PRIMARY_WEIGHT = 0.70;
  var STYLE_WEIGHT = 0.30;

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

  function axisSimilarity(character, vector, axisMax) {
    var sum = 0;
    for (var i = 0; i < AXES.length; i++) {
      var axis = AXES[i];
      var userValue = normalizeAxisScore(axis, vector, axisMax);
      var targetPole = axisPole(axis, character.mbti);
      var directionalMatch = userValue === 0
        ? 0.5
        : (Math.sign(userValue) === targetPole ? 1 : 0);
      var profileValue = (character.profile && character.profile[axis] != null)
        ? character.profile[axis]
        : targetPole;
      var distanceCloseness = 1 - Math.abs(userValue - profileValue) / 2;
      sum += directionalMatch * 0.7 + distanceCloseness * 0.3;
    }
    return sum / AXES.length;
  }

  function styleSimilarity(character, vector, styleMax) {
    var closenessSum = 0;
    for (var i = 0; i < STYLES.length; i++) {
      var style = STYLES[i];
      var userValue = normalizeStyleScore(style, vector, styleMax);
      var charValue = (character.styleProfile && character.styleProfile[style]) || 0;
      closenessSum += 1 - Math.abs(userValue - charValue);
    }

    // top 2 user styles for alignment
    var userStyles = [];
    for (var i = 0; i < STYLES.length; i++) {
      userStyles.push([STYLES[i], normalizeStyleScore(STYLES[i], vector, styleMax)]);
    }
    userStyles.sort(function (a, b) { return b[1] - a[1]; });
    var top2 = userStyles.slice(0, 2);

    var totalWeight = top2[0][1] + top2[1][1];
    var alignment = totalWeight > 0
      ? (top2[0][1] * ((character.styleProfile && character.styleProfile[top2[0][0]]) || 0) +
         top2[1][1] * ((character.styleProfile && character.styleProfile[top2[1][0]]) || 0)) / totalWeight
      : 0.5;

    var closenessMean = closenessSum / STYLES.length;
    return closenessMean * 0.55 + alignment * 0.45;
  }

  function computeScore(character, vector, axisMax, styleMax) {
    var primary = axisSimilarity(character, vector, axisMax);
    var style = styleSimilarity(character, vector, styleMax);
    return {
      score: primary * PRIMARY_WEIGHT + style * STYLE_WEIGHT,
      primary: primary,
      style: style
    };
  }

  function rankCharacters(characters, vector, axisMax, styleMax) {
    var results = [];
    for (var i = 0; i < characters.length; i++) {
      var r = computeScore(characters[i], vector, axisMax, styleMax);
      results.push({
        character: characters[i],
        score: r.score,
        primary: r.primary,
        style: r.style
      });
    }
    results.sort(function (a, b) { return b.score - a.score; });
    return results;
  }

  function deriveMbti(vector) {
    return ((vector.ei || 0) >= 0 ? 'E' : 'I') +
           ((vector.sn || 0) >= 0 ? 'N' : 'S') +
           ((vector.tf || 0) >= 0 ? 'T' : 'F') +
           ((vector.jp || 0) >= 0 ? 'J' : 'P');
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
