/**
 * CHTI — Chiikawa MBTI Quiz App
 * Mobile-first, WeChat-friendly. Depends on scoring-core.js (loaded first).
 */
;(function () {
"use strict";

const SC = window.ScoringCore;
if (!SC) {
  document.querySelector("#errorRetry").addEventListener("click", () => location.reload());
  document.querySelector("#screenHome").classList.remove("active");
  document.querySelector("#screenError").classList.add("active");
  document.querySelector("#errorRetry").focus();
  return;
}
const { AXES, STYLES, SCORE_KEYS } = SC;

/* ===== constants ===== */
const STORAGE_KEY = "chti-state-v3";
const LEGACY_STORAGE_KEYS = ["chti-state-v1", "chti-state-v2"];
const LEGACY_V2_BANK = "28:cbcb9348";
const HOME_PATH = "/";
const HOME_TITLE = "Chiikawa MBTI 测试 | 测你像哪个吉伊卡哇角色";
const PICK_DELAY = 190;
const STYLE_LABELS = {
  warmth: "接住别人",
  weirdness: "脑洞感",
  showmanship: "存在感",
  discipline: "收束力",
  edge: "锋利度",
  softness: "敏感度"
};
const AXIS_LABELS = {
  ei: [["E", "外向"], ["I", "内向"]],
  sn: [["N", "直觉"], ["S", "实感"]],
  tf: [["T", "思考"], ["F", "情感"]],
  jp: [["J", "判断"], ["P", "知觉"]]
};
const PROGRESS_TIPS = [
  "先凭第一反应答，别想太久。",
  "进度过半，你的四维轮廓开始成形。",
  "快到终点了，风格差异正在拉开。",
  "最后几题，别回头修人设。"
];
const FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', sans-serif";

/* ===== mutable state ===== */
let questions = [];
let characters = [];
let totalQuestions = 0;
let axisMax = {};
let styleMax = {};
let latestResult = null;
let pendingPick = 0;
let loading = false;
let ready = false;
let questionBank = "";
let posterAsset = null;
let posterEpoch = 0;
let sharedCode = "";
let hashReturnScreen = null;

const state = { answers: [], scores: SC.emptyVector() };

/* ===== DOM refs ===== */
const $ = (sel) => document.querySelector(sel);
const screenHome   = $("#screenHome");
const screenQuiz   = $("#screenQuiz");
const screenDetail = $("#screenDetail");
const screenResult = $("#screenResult");
const screenError  = $("#screenError");
const screens = [screenHome, screenQuiz, screenDetail, screenResult, screenError];
const errorRetry   = $("#errorRetry");
const rosterGrid   = $("#rosterGrid");
const detailBack   = $("#detailBack");
const detailHero   = $("#detailHero");
const detailBody   = $("#detailBody");
const detailStartQuiz = $("#detailStartQuiz");
const restartTop   = $("#restartTop");
const startButton  = $("#startButton");
const heroLength   = $("#heroLength");
const heroResume   = $("#heroResume");
const resumeCount  = $("#resumeCount");
const resumeFill   = $("#resumeFill");
const resumeContinueBtn = $("#resumeContinue");
const resumeRestartBtn  = $("#resumeRestart");
const progressCount  = $("#progressCount");
const progressTip    = $("#progressTip");
const progressFill   = $("#progressFill");
const qStage         = $("#qStage");
const questionScene  = $("#questionScene");
const questionIndex  = $("#questionIndex");
const questionTitle  = $("#questionTitle");
const answersEl      = $("#answers");
const backBtn        = $("#backBtn");
const resultCard     = $("#resultCard");
const axesCard       = $("#axesCard");
const axesTitle      = $("#axesTitle");
const axesList       = $("#axesList");
const styleTagsEl    = $("#styleTags");
const evidenceList   = $("#evidenceList");
const evidenceTitle  = $("#evidenceTitle");
const sbtIHeading    = $("#sbtIHeading");
const sbtIReasonEl   = $("#sbtIReason");
const groupRole      = $("#groupRole");
const todayRemark    = $("#todayRemark");
const bestMatch      = $("#bestMatch");
const worstMatch     = $("#worstMatch");
const bestMatchReason  = $("#bestMatchReason");
const worstMatchReason = $("#worstMatchReason");
const traitSignature = $("#traitSignature");
const traitEnergy    = $("#traitEnergy");
const traitStress    = $("#traitStress");
const deputyCard     = $("#deputyCard");
const shareCopy      = $("#shareCopy");
const copyButton     = $("#copyButton");
const downloadButton = $("#downloadButton");
const restartButton  = $("#restartButton");
const copyFeedback   = $("#copyFeedback");
const wechatTip      = $("#wechatTip");
const posterOutput   = $("#posterOutput");
const posterImage    = $("#posterImage");
const posterDownload = $("#posterDownload");
const posterShare    = $("#posterShare");

const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
const isAppleTouch = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const reducedMotion = () => !!(motionQuery && motionQuery.matches);

/* ===== helpers ===== */
function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

/** Sanitize a CSS color value — only allow hex, rgb(), named colors */
function safeColor(c, fallback) {
  if (!c) return fallback;
  if (/^#[0-9A-Fa-f]{3,8}$/.test(c)) return c;
  if (/^[a-zA-Z]+$/.test(c)) return c;
  if (/^rgba?\(\s*[\d.,\s%]+\)$/.test(c)) return c;
  return fallback;
}

function safeImagePath(path) {
  if (typeof path !== "string") return "";
  const parts = path.split("/");
  if (parts[0] !== "images" || parts.length !== 3 ||
      parts.some(part => !part || part === "." || part === ".." || /[\\:\u0000-\u001f]/.test(part)) ||
      !/\.(?:png|jpe?g|webp)$/i.test(parts[2])) return "";
  return "/" + parts.map(encodeURIComponent).join("/");
}

function imgEl(c, size, eager = false) {
  const text = esc(String(c.name).slice(0, 2));
  const style = `--character-fallback-size:${Math.round(size * 0.3)}px`;
  if (!c.image) return `<span class="character-fallback" style="${style}">${text}</span>`;
  return `<img class="character-art" src="${esc(c.image)}" alt="${esc(c.name)}" width="${size}" height="${size}" ` +
    `${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer" style="${style}" data-fallback="${text}">`;
}

function artEl(c, size, eager = false) {
  return `<span class="art" style="--size:${size}px;--tint:${safeColor(c.color, "#FFD0A0")}">${imgEl(c, size, eager)}</span>`;
}

function replaceFailedImage(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.matches(".character-art")) return;
  const fallback = document.createElement("span");
  fallback.className = "character-fallback";
  fallback.style.setProperty("--character-fallback-size", image.style.getPropertyValue("--character-fallback-size"));
  fallback.textContent = image.dataset.fallback;
  image.replaceWith(fallback);
}

function styleRanking(values) {
  return STYLES.map(style => [style, values(style)]).sort((a, b) => b[1] - a[1]);
}

function topStyleLabels(scores, count = 3) {
  return styleRanking(style => SC.normalizeStyleScore(style, scores, styleMax))
    .slice(0, count).map(([style]) => STYLE_LABELS[style]);
}

function axisValues(scores) {
  return AXES.map(axis => SC.normalizeAxisScore(axis, scores, axisMax));
}

function profileAxes(character) {
  const p = character.profile;
  if (!p || AXES.some(axis => !Number.isFinite(p[axis]))) return null;
  return AXES.map(axis => Math.max(-1, Math.min(1, p[axis])));
}

function profileStyles(character) {
  const p = character.styleProfile;
  if (!p) return [];
  return styleRanking(style => Number(p[style]) || 0).slice(0, 3).map(([style]) => STYLE_LABELS[style]);
}

function rank(scores) {
  return SC.rankCharacters(characters, scores, axisMax, styleMax);
}

function vibrate() {
  try { if (navigator.vibrate) navigator.vibrate(8); } catch {}
}

/* ===== init ===== */
function init() {
  errorRetry.addEventListener("click", loadAndOpen);
  detailBack.addEventListener("click", () => showScreen(screenHome));
  detailStartQuiz.addEventListener("click", onStart);
  resumeContinueBtn.addEventListener("click", onStart);
  resumeRestartBtn.addEventListener("click", startFresh);
  backBtn.addEventListener("click", goBack);
  startButton.addEventListener("click", onStart);
  restartTop.addEventListener("click", startFresh);
  restartButton.addEventListener("click", startFresh);
  copyButton.addEventListener("click", copyResult);
  downloadButton.addEventListener("click", exportPoster);
  posterShare.addEventListener("click", sharePoster);
  answersEl.addEventListener("click", onAnswerClick);
  rosterGrid.addEventListener("click", onRosterClick);
  document.addEventListener("keydown", onKey);
  document.addEventListener("error", replaceFailedImage, true);
  window.addEventListener("hashchange", onHashChange);
  if (isWeChat) wechatTip.hidden = false;
  void loadAndOpen();
}

async function loadAndOpen() {
  if (loading || ready) return;
  loading = true;
  startButton.disabled = errorRetry.disabled = true;
  try {
    await loadData();
    renderRoster();
    ready = true;
    if (new URLSearchParams(location.search).get("quiz") === "new") {
      startFresh();
    } else {
      restoreState();
      if (!handleHash()) {
        if (state.answers.length === totalQuestions) showPersonalResult();
        else showScreen(screenHome, false);
      }
    }
  } catch (error) {
    console.error("Failed to load quiz data", error);
    ready = false;
    showScreen(screenError);
  } finally {
    startButton.disabled = !ready;
    errorRetry.disabled = false;
    loading = false;
  }
}

function bankSignature(list) {
  // A local compatibility marker, not a security token. Include answer order and weights.
  const data = JSON.stringify(list.map(q => [q.id, q.title, q.answers.map(answer =>
    [answer.text, SCORE_KEYS.map(key => answer.scores[key] || 0)])]));
  let value = 2166136261;
  for (let i = 0; i < data.length; i++) value = Math.imul(value ^ data.charCodeAt(i), 16777619);
  return `${list.length}:${(value >>> 0).toString(16)}`;
}

async function loadData() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const read = async url => {
    const response = await fetch(url, {signal: controller.signal});
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
    return response.json();
  };
  try {
    const [qData, cData, imageMap] = await Promise.all([
      read("quiz-questions.json"), read("quiz-characters.json"), read("image-map.json")
    ]);
    if (!Array.isArray(qData?.questions) || !qData.questions.length ||
        !qData.questions.every(q => q && typeof q.title === "string" && Array.isArray(q.answers) &&
          q.answers.length > 1 && q.answers.every(answer => answer && typeof answer.text === "string" &&
            answer.scores && SCORE_KEYS.every(key => answer.scores[key] === undefined || Number.isFinite(answer.scores[key])))) ||
        !Array.isArray(cData?.characters) || cData.characters.length < 2 ||
        !cData.characters.every(c => c && /^[A-Z0-9]{4}$/.test(c.code) && typeof c.name === "string") ||
        !imageMap || typeof imageMap !== "object" || Array.isArray(imageMap)) {
      throw new Error("Invalid quiz data");
    }
    questions = qData.questions;
    totalQuestions = questions.length;
    questionBank = bankSignature(questions);
    ({axisMax, styleMax} = SC.getQuestionMaxima(questions));
    characters = cData.characters.map(c => ({...c, typeCode: c.typeCode || c.sbtI, image: safeImagePath(imageMap[c.code])}));
    heroLength.textContent = `${totalQuestions} 题 · 约 ${Math.max(2, Math.round(totalQuestions * 8 / 60))} 分钟`;
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

/* ===== roster ===== */
function renderRoster() {
  rosterGrid.innerHTML = characters.map(c => `
    <a class="roster-item" href="/characters/${encodeURIComponent(c.code)}/" data-code="${esc(c.code)}" aria-label="查看${esc(c.name)}详情">
      ${artEl(c, 56)}
      <span class="roster-name">${esc(c.name)}</span>
      <span class="roster-mbti">${esc(c.mbti || "")}</span>
    </a>`).join("");
}

function onRosterClick(e) {
  const link = e.target.closest(".roster-item[data-code]");
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
  const char = characters.find(c => c.code === link.dataset.code);
  if (!char) return;
  e.preventDefault();
  renderDetail(char);
}

/* ===== screens ===== */
function focusHeading(target) {
  const heading = target.querySelector("h1, h2");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({preventScroll: true});
}

function showScreen(target, focus = true) {
  screens.forEach(s => s.classList.toggle("active", s === target));
  window.scrollTo(0, 0);
  if (focus) focusHeading(target);
}

function onStart() {
  if (!ready) return;
  if (state.answers.length === totalQuestions) {
    showPersonalResult();
    return;
  }
  saveState();
  renderQuestion();
  showScreen(screenQuiz);
}

/* ===== quiz ===== */
function renderQuestion(focus = false, direction = 0) {
  cancelPendingPick();
  const idx = state.answers.length;
  const q = questions[idx];
  const track = progressFill.parentElement;
  progressCount.textContent = `第 ${idx + 1} / ${totalQuestions} 题`;
  progressFill.style.transform = `scaleX(${idx / totalQuestions})`;
  track.setAttribute("aria-valuemax", totalQuestions);
  track.setAttribute("aria-valuenow", idx);
  track.setAttribute("aria-valuetext", `已答 ${idx} 题，共 ${totalQuestions} 题`);
  const tipIdx = Math.min(PROGRESS_TIPS.length - 1, Math.floor(idx / totalQuestions * PROGRESS_TIPS.length));
  progressTip.textContent = PROGRESS_TIPS[tipIdx];
  const scene = typeof q.scene === "string" ? q.scene.trim() : "";
  questionScene.hidden = !scene;
  questionScene.textContent = scene;
  questionIndex.textContent = `Q${idx + 1}`;
  questionTitle.textContent = q.title;
  backBtn.hidden = idx === 0;

  answersEl.classList.remove("is-busy");
  answersEl.innerHTML = q.answers.map((answer, i) =>
    `<button type="button" class="answer-btn" data-q="${idx}" data-i="${i}">` +
    `<span class="answer-key" aria-hidden="true">${"ABCD"[i] || i + 1}</span><span>${esc(answer.text)}</span></button>`
  ).join("");

  if (direction) {
    qStage.classList.remove("enter", "enter-back");
    void qStage.offsetWidth;
    qStage.classList.add(direction > 0 ? "enter" : "enter-back");
  }
  if (focus) {
    // Tapping the last choice on a short screen can leave the new title above view.
    const bounds = questionTitle.getBoundingClientRect();
    const view = window.visualViewport;
    const top = view ? view.offsetTop : 0;
    const bottom = top + (view ? view.height : window.innerHeight);
    if (bounds.top < top || bounds.bottom > bottom) {
      screenQuiz.scrollIntoView({ block: "start", behavior: "auto" });
    }
    focusHeading(screenQuiz);
  }
}

function onAnswerClick(e) {
  const button = e.target.closest(".answer-btn");
  if (!button) return;
  tapAnswer(button);
}

function tapAnswer(button) {
  const question = +button.dataset.q;
  const answer = +button.dataset.i;
  if (!ready || pendingPick || question !== state.answers.length || !screenQuiz.classList.contains("active")) return;
  if (reducedMotion()) {
    pickAnswer(question, answer);
    return;
  }
  button.classList.add("is-picked");
  answersEl.classList.add("is-busy");
  vibrate();
  pendingPick = setTimeout(() => {
    pendingPick = 0;
    pickAnswer(question, answer);
  }, PICK_DELAY);
}

function cancelPendingPick() {
  if (pendingPick) clearTimeout(pendingPick);
  pendingPick = 0;
}

function pickAnswer(question, answer) {
  if (!ready || question !== state.answers.length ||
      !screenQuiz.classList.contains("active") || !questions[question]?.answers[answer]) return;
  state.answers.push(answer);
  state.scores = scoreAnswers(state.answers);
  saveState();
  if (state.answers.length === totalQuestions) {
    progressFill.style.transform = "scaleX(1)";
    showPersonalResult();
  } else {
    renderQuestion(true, 1);
  }
}

function goBack() {
  if (!ready || !screenQuiz.classList.contains("active") || !state.answers.length) return;
  cancelPendingPick();
  state.answers.pop();
  state.scores = scoreAnswers(state.answers);
  saveState();
  renderQuestion(true, -1);
}

function onKey(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (!screenQuiz.classList.contains("active")) return;
  if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
  const n = "1234".indexOf(e.key);
  const letter = "abcd".indexOf(e.key.toLowerCase());
  const index = n >= 0 ? n : letter;
  if (index >= 0) {
    const button = answersEl.querySelectorAll(".answer-btn")[index];
    if (button) { e.preventDefault(); button.focus({preventScroll: true}); tapAnswer(button); }
  } else if (e.key === "Backspace" || e.key === "ArrowLeft") {
    if (!backBtn.hidden) { e.preventDefault(); goBack(); }
  }
}

function scoreAnswers(answers) {
  const scores = SC.emptyVector();
  answers.forEach((answer, index) => {
    const values = questions[index].answers[answer].scores;
    for (const key of SCORE_KEYS) scores[key] += values[key] || 0;
  });
  return scores;
}

/* ===== result rendering (all dynamic content escaped) ===== */
function heroHtml(c, { eyebrow, name, pre = "", score, headingId }) {
  return `
    <div class="r-hero-top">
      ${artEl(c, 112, true)}
      <div class="r-hero-text">
        ${pre ? "" : `<p class="result-eyebrow">${esc(eyebrow)}</p>`}
        <h2 class="result-name" id="${headingId}">${pre ? `<span class="result-pre">${esc(pre)} </span>` : ""}${esc(name)}</h2>
        <p class="result-title">${esc(c.title)}</p>
      </div>
    </div>
    <p class="result-oneliner">${esc(c.oneLiner)}</p>
    <div class="chip-row">
      <span class="chip">${esc(c.typeCode)}</span>
      <span class="chip">${esc(c.mbti)}</span>
      ${Number.isFinite(score) ? `<span class="chip chip-accent score-pill">相似度 <b>${score}</b>%</span>` : ""}
      ${c.groupRole ? `<span class="chip">${esc(c.groupRole)}</span>` : ""}
    </div>`;
}

function setTint(el, c) {
  el.style.setProperty("--tint", safeColor(c.color, "#FFD0A0"));
}

function axisLeanText(v, axis) {
  const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
  const pct = Math.round(50 + Math.abs(v) * 50);
  if (Math.abs(v) < 0.02) return { label: "均衡", pct: 50, letter: "" };
  return v > 0 ? { label: pn, pct, letter: pl } : { label: nn, pct, letter: nl };
}

function renderAxes(values, title) {
  axesCard.hidden = !values;
  if (!values) return;
  axesTitle.textContent = title;
  axesList.innerHTML = axesMarkup(values);
}

function axesMarkup(values) {
  return AXES.map((axis, i) => {
    const v = values[i];
    const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
    const lean = axisLeanText(v, axis);
    const leftOn = v >= 0.02, rightOn = v <= -0.02;
    return `
      <div class="axis" role="img" aria-label="${esc(pn)}与${esc(nn)}：偏${esc(lean.label)} ${lean.pct}%">
        <div class="axis-labels">
          <span class="${leftOn ? "on" : ""}">${pl} ${pn}${leftOn ? ` <span class="axis-pct">${lean.pct}%</span>` : ""}</span>
          ${!leftOn && !rightOn ? `<span class="mid">均衡</span>` : ""}
          <span class="${rightOn ? "on" : ""}">${rightOn ? `<span class="axis-pct">${lean.pct}%</span> ` : ""}${nn} ${nl}</span>
        </div>
        <div class="axis-track"><span class="axis-fill${v > 0 ? " left" : ""}" style="--v:${Math.abs(v).toFixed(3)}"></span></div>
      </div>`;
  }).join("");
}

function renderStyleTags(tags) {
  styleTagsEl.innerHTML = tags.map((t, i) => `<span class="chip ${i === 0 ? "chip-accent" : ""}">${esc(t)}</span>`).join("");
  styleTagsEl.hidden = !tags.length;
}

function renderCommon(c) {
  evidenceList.innerHTML = (c.evidence || []).map(e => `<li>${esc(e)}</li>`).join("");
  sbtIHeading.textContent = `${c.sbtI} · ${c.sbtIFull}`;
  groupRole.textContent = c.groupRole || "";
  todayRemark.textContent = c.todayRemark || "";
  bestMatch.textContent = c.bestMatch || "";
  worstMatch.textContent = c.worstMatch || "";
  const d = c.detail || {};
  traitSignature.textContent = d.signature || "";
  traitEnergy.textContent = d.energyLevel || "";
  traitStress.textContent = d.stressBehavior || "";
}

function showPersonalResult() {
  computeAndShow();
  showScreen(screenResult);
}

function computeAndShow() {
  createResultView();
  try {
    const ranked = rank(state.scores);
    if (ranked.length < 2) {
      fallbackResult();
      return;
    }
    const primary = ranked[0].character;
    const secondary = ranked[1].character;
    const matchRate = Math.round(SC.clamp01(ranked[0].score) * 100);
    const mbtiGuess = SC.deriveMbti(state.scores, primary.mbti);
    const styleTags = topStyleLabels(state.scores);
    const axes = axisValues(state.scores);
    const shareUrl = `${location.origin}/share/${encodeURIComponent(primary.code)}/`;

    latestResult = { primary, secondary, matchRate, mbtiGuess, styleTags, shareUrl, axes };
    document.title = `我是 ${primary.name} | CHTI`;

    setTint(resultCard, primary);
    resultCard.innerHTML = heroHtml(primary, { eyebrow: "你的角色卡", pre: "你是", name: primary.name, score: matchRate, headingId: "resultName" });
    renderAxes(axes, `你的四维倾向 · ${mbtiGuess}`);
    renderStyleTags(styleTags);
    renderCommon(primary);
    sbtIReasonEl.textContent =
      `你的四维偏好更接近 ${mbtiGuess}，再叠加「${styleTags.slice(0, 2).join(" / ")}」这组风格信号，因此最像 ${primary.name}。${primary.sbtIReason || ""}`;
    bestMatchReason.textContent = primary.bestMatchReason || "";
    worstMatchReason.textContent = primary.worstMatchReason || "";
    renderDeputy(secondary, Math.round(SC.clamp01(ranked[1].score) * 100));

    shareCopy.value =
      `测出来了，我这次抽到的是 ${primary.name}。\n` +
      `${primary.typeCode} / ${mbtiGuess}\n` +
      `${primary.oneLiner}\n` +
      `我这次的风格标签：${styleTags.join("、")}。\n` +
      `副卡是 ${secondary.name}。\n` +
      `CHTI 说我：${primary.summary}\n` +
      `你也去测测，看你会抽到谁：${shareUrl}`;

    restartTop.hidden = false;
    saveState();
  } catch (e) {
    console.error("render error", e);
    fallbackResult();
  }
}

function createResultView() {
  clearPoster();
  latestResult = null;
  deputyCard.hidden = false;
  evidenceTitle.textContent = "为什么像";
  copyButton.disabled = downloadButton.disabled = false;
  restartButton.textContent = "再测一次";
  copyFeedback.textContent = "";
}

function fallbackResult() {
  latestResult = null;
  resultCard.innerHTML = `<h2 class="result-name" id="resultName">暂未生成结果</h2><p class="result-title">可以点「再测一次」重新作答。</p>`;
  axesCard.hidden = true;
  deputyCard.replaceChildren();
  deputyCard.hidden = true;
  copyButton.disabled = downloadButton.disabled = true;
  shareCopy.value = "";
  restartTop.hidden = false;
}

function renderDeputy(c, score) {
  deputyCard.innerHTML = `
    <h3 class="card-label">副卡</h3>
    <div class="deputy">
      ${artEl(c, 64)}
      <div>
        <div class="deputy-name">${esc(c.name)} <span class="chip" style="height:22px;font-size:11px;vertical-align:2px">${esc(c.typeCode)} · ${esc(c.mbti)}</span></div>
        <div class="deputy-sub">${esc(c.title)}${Number.isFinite(score) ? ` · 相似度 ${score}%` : ""}</div>
        <div class="deputy-one">${esc(c.oneLiner)}</div>
      </div>
    </div>`;
}

/* ===== detail page ===== */
function updateDetailCTA() {
  const done = state.answers.length === totalQuestions;
  detailStartQuiz.textContent = done ? "查看我的结果" : state.answers.length ? "继续作答" : "开始测试";
}

function detailCard(label, body, cls = "card-text") {
  return body ? `<section class="card"><h3 class="card-label">${esc(label)}</h3><p class="${cls}">${esc(body)}</p></section>` : "";
}

function renderDetail(c) {
  const d = c.detail || {};
  setTint(detailHero, c);
  detailHero.innerHTML = heroHtml(c, { eyebrow: `${c.sbtI} · ${c.sbtIFull}`, name: c.name, score: NaN, headingId: "detailName" });
  const achievements = (d.achievements || []).map(a => `<li>${esc(a)}</li>`).join("");
  const axes = profileAxes(c);
  detailBody.innerHTML =
    (axes ? `<section class="card"><h3 class="card-label">${esc(c.name)} 的四维画像</h3><div class="axes">${axesMarkup(axes)}</div></section>` : "") +
    detailCard(`${c.sbtI} 是什么`, c.sbtIReason) +
    detailCard("性格", d.personality) +
    (achievements ? `<section class="card"><h3 class="card-label">名场面</h3><ol class="num-list">${achievements}</ol></section>` : "") +
    detailCard("搞笑分析", d.funnyAnalysis) +
    `<div class="grid-2">${detailCard("喜欢", d.likes)}${detailCard("讨厌", d.dislikes)}</div>` +
    `<div class="grid-2">${detailCard("压力反应", d.stressBehavior)}${detailCard("电量", d.energyLevel)}</div>` +
    detailCard("口头禅", d.signature, "quote") +
    `<div class="grid-2">${detailCard("最搭", c.bestMatch, "card-strong")}${detailCard("最怕遇到", c.worstMatch, "card-strong")}</div>`;
  updateDetailCTA();
  showScreen(screenDetail);
}

/* ===== copy ===== */
async function copyResult() {
  try {
    await navigator.clipboard.writeText(shareCopy.value);
    copyFeedback.textContent = "文案已复制，微信里直接粘贴就行。";
  } catch {
    shareCopy.scrollIntoView({ block: "nearest", behavior: "auto" });
    copyFeedback.textContent = "无法自动复制，请长按文案框选中文字再复制。";
  }
}

/* ===== poster export ===== */
function clearPoster() {
  posterEpoch++;
  if (posterAsset) URL.revokeObjectURL(posterAsset.url);
  posterAsset = null;
  posterOutput.hidden = true;
  posterImage.removeAttribute("src");
  posterDownload.removeAttribute("href");
  posterShare.hidden = true;
  posterShare.disabled = false;
}

function posterDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function exportPoster() {
  if (!latestResult) return;
  if (posterAsset) {
    posterOutput.scrollIntoView({block: "center", behavior: reducedMotion() ? "auto" : "smooth"});
    posterImage.focus({preventScroll: true});
    return;
  }
  const result = latestResult;
  const generation = posterEpoch;
  downloadButton.disabled = true;
  copyFeedback.textContent = "正在生成海报…";
  try {
    const blob = await makePosterCanvas(result);
    // Keep a real PNG preview that can be long-pressed on Apple and WeChat
    // views, where the system image menu may not save blob URLs.
    const preview = isWeChat || isAppleTouch ? await posterDataUrl(blob).catch(() => "") : "";
    if (generation !== posterEpoch) return;
    const name = `chti-${result.primary.code.toLowerCase()}.png`;
    const url = URL.createObjectURL(blob);
    posterAsset = {blob, url, name};
    posterImage.src = preview || url;
    posterDownload.href = url;
    posterDownload.download = name;
    posterOutput.hidden = false;
    posterShare.hidden = isWeChat || !navigator.share || !navigator.canShare || typeof File !== "function";
    copyFeedback.textContent = isWeChat ? "海报已生成，长按图片即可保存或转发。" : "海报已生成，可下载 PNG 或长按图片保存。";
    posterOutput.scrollIntoView({block: "center", behavior: reducedMotion() ? "auto" : "smooth"});
    posterImage.focus({preventScroll: true});
  } catch {
    if (generation === posterEpoch) copyFeedback.textContent = "海报生成失败，请重试。";
  } finally {
    if (generation === posterEpoch) downloadButton.disabled = false;
  }
}

async function sharePoster() {
  if (!posterAsset) return;
  const asset = posterAsset;
  posterShare.disabled = true;
  try {
    const file = new File([asset.blob], asset.name, {type: "image/png"});
    if (!navigator.canShare({files: [file]})) throw new Error("File sharing unavailable");
    // Do not do async image generation before invoking native sharing.
    await navigator.share({files: [file], title: "CHTI 角色卡"});
    if (posterAsset === asset) copyFeedback.textContent = "海报已交给系统分享。";
  } catch (error) {
    if (posterAsset === asset) copyFeedback.textContent = error?.name === "AbortError"
      ? "已关闭分享；仍可下载 PNG 或长按图片。"
      : "系统不能分享这张图；请下载 PNG 或长按图片保存。";
  } finally {
    if (posterAsset === asset) posterShare.disabled = false;
  }
}

/* ===== canvas poster (always light theme) ===== */
function hexRgb(hex) {
  let h = String(hex || "").replace("#", "");
  if (h.length === 3) h = h.split("").map(x => x + x).join("");
  if (!/^[0-9a-f]{6}/i.test(h)) return [255, 208, 160];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}

function mixRgb(hex, base, t) {
  const a = hexRgb(hex), b = hexRgb(base);
  return `rgb(${a.map((v, i) => Math.round(v * t + b[i] * (1 - t))).join(",")})`;
}

function fitFont(ctx, text, weight, size, maxW, min = 36) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > min && ctx.measureText(text).width > maxW) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

async function makePosterCanvas({ primary, secondary, matchRate, mbtiGuess, axes, styleTags }) {
  const W = 1080, X = 72, CW = W - X * 2;
  let H = 1900;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const tint = safeColor(primary.color, "#FFD0A0");
  const ink = "#2B2119", ink2 = "#66564A", ink3 = "#8C7B6D", accent = "#E8607F";

  // background
  ctx.fillStyle = "#FBF6F0";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, 0, 40, W * 0.85, 0, 900);
  glow.addColorStop(0, mixRgb(tint, "#FBF6F0", 0.55));
  glow.addColorStop(1, "rgba(251,246,240,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // brand
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(X + 16, 92, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText("CHTI", X + 44, 104);
  ctx.fillStyle = ink3;
  ctx.font = `600 26px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(secondary ? "我的 Chiikawa 角色卡" : "好友分享的角色卡", W - X, 102);
  ctx.textAlign = "start";

  // hero panel
  let y = 150;
  ctx.fillStyle = mixRgb(tint, "#FFFFFF", 0.32);
  roundRect(ctx, X, y, CW, 420, 48);
  ctx.fill();
  const cx = X + 190, cy = y + 210, r = 150;
  ctx.fillStyle = "#FFFBF6";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  const box = 216;
  if (primary.image) {
    try {
      const img = await loadImage(primary.image);
      const fit = Math.min(box / img.naturalWidth, box / img.naturalHeight);
      const w = img.naturalWidth * fit, h = img.naturalHeight * fit;
      ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      ctx.globalCompositeOperation = "source-over";
    } catch {
      drawInitialsFallback(ctx, primary.name, cx - box / 2, cy - box / 2, box);
    }
  } else {
    drawInitialsFallback(ctx, primary.name, cx - box / 2, cy - box / 2, box);
  }
  const tx = X + 380, tw = CW - 380 - 40;
  ctx.fillStyle = ink2;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText(secondary ? "我抽到的是" : "TA 抽到的是", tx, y + 118);
  ctx.fillStyle = ink;
  fitFont(ctx, primary.name, 850, 76, tw);
  ctx.fillText(primary.name, tx, y + 200);
  ctx.fillStyle = ink2;
  ctx.font = `700 32px ${FONT}`;
  wrapText(ctx, primary.title, tx, y + 256, tw, 42, 2);
  let px = tx;
  const chips = [primary.typeCode, mbtiGuess || primary.mbti];
  if (Number.isFinite(matchRate)) chips.push(`相似度 ${matchRate}%`);
  chips.forEach((t, i) => { px += drawPill(ctx, px, y + 322, t, i === 2 ? "#FDE7EC" : "rgba(255,255,255,0.8)", i === 2 ? "#B83A5A" : ink) + 10; });

  // one-liner
  y += 470;
  ctx.fillStyle = ink;
  ctx.font = `700 40px ${FONT}`;
  const quoteEnd = wrapText(ctx, `“${primary.oneLiner}”`, X, y + 20, CW, 56, 2);
  y = quoteEnd + 70;

  // axes
  if (axes) {
    ctx.fillStyle = ink3;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(secondary ? "四维倾向" : "四维画像", X, y);
    y += 30;
    const colW = (CW - 40) / 2;
    AXES.forEach((axis, i) => {
      const v = axes[i];
      const col = i % 2, row = Math.floor(i / 2);
      const ax = X + col * (colW + 40), ay = y + row * 92;
      const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
      const lean = axisLeanText(v, axis);
      ctx.font = `700 26px ${FONT}`;
      ctx.fillStyle = v > 0.02 ? ink : ink3;
      ctx.fillText(`${pn}${v > 0.02 ? " " + lean.pct + "%" : ""}`, ax, ay + 32);
      ctx.textAlign = "right";
      ctx.fillStyle = v < -0.02 ? ink : ink3;
      ctx.fillText(`${v < -0.02 ? lean.pct + "% " : ""}${nn}`, ax + colW, ay + 32);
      ctx.textAlign = "start";
      ctx.fillStyle = "#EFE5DA";
      roundRect(ctx, ax, ay + 48, colW, 14, 7);
      ctx.fill();
      const half = colW / 2, len = Math.max(6, Math.abs(v) * half);
      ctx.fillStyle = accent;
      roundRect(ctx, v > 0 ? ax + half - len : ax + half, ay + 48, len, 14, 7);
      ctx.fill();
      ctx.fillStyle = "#FBF6F0";
      ctx.fillRect(ax + half - 1.5, ay + 46, 3, 18);
    });
    y += 2 * 92 + 40;
  }

  // evidence card
  const ev = (primary.evidence || []).slice(0, 3);
  const evH = 96 + ev.length * 54;
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, X, y, CW, evH, 36);
  ctx.fill();
  ctx.fillStyle = ink3;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(secondary ? "为什么像" : "角色特点", X + 40, y + 58);
  ctx.font = `500 30px ${FONT}`;
  ev.forEach((item, i) => {
    const iy = y + 112 + i * 54;
    ctx.fillStyle = "#FDE7EC";
    ctx.beginPath();
    ctx.arc(X + 56, iy - 10, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#B83A5A";
    ctx.font = `800 20px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), X + 56, iy - 3);
    ctx.textAlign = "start";
    ctx.fillStyle = ink2;
    ctx.font = `500 30px ${FONT}`;
    wrapText(ctx, item, X + 90, iy, CW - 130, 40, 1);
  });
  y += evH + 24;

  // bottom tiles
  const tiles = [["群聊职位", primary.groupRole || ""]];
  if (secondary) tiles.push(["副卡", `${secondary.name} · ${secondary.typeCode}`]);
  else if (styleTags && styleTags.length) tiles.push(["风格", styleTags.join(" / ")]);
  const tW = (CW - 24 * (tiles.length - 1)) / tiles.length;
  tiles.forEach(([label, value], i) => {
    const bx = X + i * (tW + 24);
    ctx.fillStyle = "#FFFFFF";
    roundRect(ctx, bx, y, tW, 130, 32);
    ctx.fill();
    ctx.fillStyle = ink3;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(label, bx + 32, y + 50);
    ctx.fillStyle = ink;
    ctx.font = `800 32px ${FONT}`;
    wrapText(ctx, value, bx + 32, y + 100, tW - 64, 40, 1);
  });

  // crop to content, then footer
  H = Math.round(y + 130 + 150);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d");
  octx.drawImage(canvas, 0, 0);
  octx.fillStyle = "#FBF6F0";
  octx.fillRect(0, y + 130, W, H - y - 130);
  return finishPoster(out, octx, W, H, X, ink3, accent);
}

function finishPoster(canvas, ctx, W, H, X, ink3, accent) {
  ctx.fillStyle = "rgba(64,42,24,0.08)";
  ctx.fillRect(X, H - 122, W - X * 2, 2);
  ctx.fillStyle = ink3;
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(`你也来测测 → ${location.host}`, X, H - 64);
  ctx.textAlign = "right";
  ctx.fillStyle = accent;
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText("CHTI · Chiikawa 性格测试", W - X, H - 64);
  ctx.textAlign = "start";

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => b ? resolve(b) : reject(new Error("canvas toBlob failed")), "image/png");
  });
}

/* ===== canvas helpers ===== */
function loadImage(src) {
  if (!src) return Promise.reject(new Error("empty image src"));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawInitialsFallback(ctx, name, x, y, size) {
  ctx.fillStyle = "#8B6D4E";
  ctx.font = `700 ${size * 0.36}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name.slice(0, 2), x + size / 2, y + size / 2);
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

function drawPill(ctx, x, y, text, bg, color) {
  ctx.font = `700 26px ${FONT}`;
  const w = ctx.measureText(text).width + 40;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, 52, 26);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x + 20, y + 35);
  return w;
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines = Infinity) {
  const lines = [];
  let line = "";
  for (const ch of Array.from(text || "")) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return y + Math.max(0, lines.length - 1) * lineH;
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ===== state persistence ===== */
function forgetSaved() {
  try {
    for (const key of [STORAGE_KEY, ...LEGACY_STORAGE_KEYS]) localStorage.removeItem(key);
  } catch {}
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({version: 3, bank: questionBank, answers: state.answers}));
  } catch {}
}

function updateResume() {
  const count = state.answers.length;
  heroResume.hidden = !count || count === totalQuestions;
  startButton.hidden = !heroResume.hidden;
  resumeCount.textContent = String(count);
  resumeFill.style.transform = `scaleX(${totalQuestions ? count / totalQuestions : 0})`;
  updateDetailCTA();
}

function validAnswers(answers) {
  return Array.isArray(answers) && answers.length <= totalQuestions &&
    answers.every((value, i) => Number.isInteger(value) && value >= 0 && value < questions[i].answers.length);
}

function restoreState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved.version !== 3 || saved.bank !== questionBank || !validAnswers(saved.answers)) {
        throw new Error("Stale or invalid answers");
      }
      state.answers = saved.answers;
      state.scores = scoreAnswers(state.answers);
    } else if (questionBank === LEGACY_V2_BANK) {
      // v2 never persisted a bank fingerprint. Only this known release can adopt
      // old answer indices; rebuild scores and progress from current questions.
      const old = JSON.parse(localStorage.getItem("chti-state-v2") || "null");
      if (old?.version === 2 && validAnswers(old.answers)) {
        state.answers = old.answers;
        state.scores = scoreAnswers(state.answers);
        saveState();
      }
    }
    for (const key of LEGACY_STORAGE_KEYS) localStorage.removeItem(key);
  } catch {
    forgetSaved();
  }
  updateResume();
}

function startFresh() {
  if (!ready) return;
  cancelPendingPick();
  sharedCode = "";
  hashReturnScreen = null;
  forgetSaved();
  state.answers = [];
  state.scores = SC.emptyVector();
  clearPoster();
  latestResult = null;
  copyFeedback.textContent = "";
  document.title = HOME_TITLE;
  try { history.replaceState(null, "", HOME_PATH); } catch {}
  restartTop.hidden = true;
  updateResume();
  onStart();
}

/* ===== shared-card preview via #share/CODE ===== */
function handleHash() {
  const match = /^#share\/([A-Z0-9]{4})\/?$/.exec(location.hash);
  if (!match) return false;
  const primary = characters.find(c => c.code === match[1]);
  if (!primary) return false;
  if (sharedCode === primary.code) return true;
  if (!sharedCode) {
    hashReturnScreen = [screenHome, screenQuiz, screenDetail, screenResult]
      .find(screen => screen.classList.contains("active")) || screenHome;
  }
  sharedCode = primary.code;
  showSharePreview(primary);
  return true;
}

function onHashChange() {
  if (!ready || handleHash() || !sharedCode) return;
  const target = hashReturnScreen;
  sharedCode = "";
  hashReturnScreen = null;
  clearPoster();
  latestResult = null;
  document.title = HOME_TITLE;
  restartTop.hidden = true;
  updateResume();
  if (target === screenDetail) showScreen(screenDetail);
  else if (state.answers.length === totalQuestions) showPersonalResult();
  else if (target === screenQuiz) onStart();
  else showScreen(screenHome);
}

function showSharePreview(primary) {
  createResultView();
  evidenceTitle.textContent = "角色特点";
  const mbtiGuess = primary.mbti || "????";
  const styleTags = profileStyles(primary);
  const axes = profileAxes(primary);
  const shareUrl = `${location.origin}/share/${encodeURIComponent(primary.code)}/`;

  latestResult = {primary, secondary: null, matchRate: null, mbtiGuess, styleTags, shareUrl, axes};
  document.title = `${primary.name}的分享角色卡 | CHTI`;
  restartButton.textContent = "我也测测";

  setTint(resultCard, primary);
  resultCard.innerHTML = heroHtml(primary, { eyebrow: "好友分享的角色卡", name: primary.name, score: NaN, headingId: "resultName" });
  renderAxes(axes, `${primary.name} 的四维画像`);
  renderStyleTags(styleTags);
  renderCommon(primary);
  sbtIReasonEl.textContent = primary.sbtIReason || "";
  bestMatchReason.textContent = "";
  worstMatchReason.textContent = "";
  deputyCard.replaceChildren();
  deputyCard.hidden = true;

  shareCopy.value =
    `好友分享来了一个 ${primary.name} 的角色卡。\n` +
    `你也去测测，看你会抽到谁：${shareUrl}`;

  restartTop.hidden = false;
  showScreen(screenResult);
}

/* ===== go ===== */
init();

})();
