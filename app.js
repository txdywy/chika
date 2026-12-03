/**
 * CHTI — Chiikawa MBTI Quiz App
 * Mobile-first, WeChat-friendly
 * Depends on: scoring-core.js (loaded before this script)
 */
;(function () {
"use strict";

/* ===== scoring core (loaded via <script src="scoring-core.js">) ===== */
const SC = window.ScoringCore;
if (!SC) {
  document.querySelector("#errorRetry").addEventListener("click", () => location.reload());
  document.querySelector("#screenHome").classList.remove("active");
  document.querySelector("#screenError").classList.add("active");
  document.querySelector("#errorRetry").focus();
  return;
}
const { STYLES, SCORE_KEYS } = SC;

/* ===== constants ===== */
const STORAGE_KEY = "chti-state-v3";
const LEGACY_STORAGE_KEYS = ["chti-state-v1", "chti-state-v2"];
const LEGACY_V2_BANK = "28:cbcb9348";
const HOME_PATH = "/";
const STYLE_LABELS = {
  warmth: "接住别人",
  weirdness: "脑洞感",
  showmanship: "存在感",
  discipline: "收束力",
  edge: "锋利度",
  softness: "敏感度"
};
const PROGRESS_TIPS = [
  "前 6 题，先按直觉答。",
  "做到一半了，四维偏好开始成形。",
  "快到最后了，风格差异会拉开。",
  "最后几题，别回头修人设。"
];

/* ===== mutable state ===== */
let questions = [];
let characters = [];
let totalQuestions = 0;
let axisMax = {};
let styleMax = {};
let latestResult = null;
let isAnswering = false;
let loading = false;
let ready = false;
let questionBank = "";
let posterAsset = null;
let posterEpoch = 0;
let sharedCode = "";
let hashReturnScreen = null;

const state = {
  answers: [],
  scores: SC.emptyVector()
};

/* ===== DOM refs ===== */
const $ = (sel) => document.querySelector(sel);
const screenHome   = $("#screenHome");
const screenQuiz   = $("#screenQuiz");
const screenDetail = $("#screenDetail");
const screenResult = $("#screenResult");
const screenError  = $("#screenError");
const errorRetry   = $("#errorRetry");
const rosterGrid   = $("#rosterGrid");
const detailBack   = $("#detailBack");
const detailStartQuiz = $("#detailStartQuiz");
const restartTop   = $("#restartTop");
const startButton  = $("#startButton");
const heroResume   = $("#heroResume");
const resumeCount  = $("#resumeCount");
const resumeContinueBtn = $("#resumeContinue");
const resumeRestartBtn  = $("#resumeRestart");
const progressCount  = $("#progressCount");
const progressTip    = $("#progressTip");
const progressFill   = $("#progressFill");
const questionIndex  = $("#questionIndex");
const questionTitle  = $("#questionTitle");
const answersEl      = $("#answers");
const backBtn        = $("#backBtn");
const resultCard     = $("#resultCard");
const posterEl       = $("#poster");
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

/* ===== helpers ===== */
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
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

function imgEl(c, size) {
  const text = esc(String(c.name).slice(0, 2));
  const style = `--character-fallback-size:${Math.round(size * 0.3)}px`;
  if (!c.image) return `<span class="character-fallback" style="${style}">${text}</span>`;
  return `<img class="character-art" src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" referrerpolicy="no-referrer" style="${style}" data-fallback="${text}">`;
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

function emptyScores() {
  return SC.emptyVector();
}

/* ===== scoring wrappers (delegate to scoring-core) ===== */
function normalizeStyleScore(style, scores) {
  return SC.normalizeStyleScore(style, scores, styleMax);
}

function topStyleLabels(scores, count = 2) {
  return STYLES
    .map(style => [style, normalizeStyleScore(style, scores)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([style]) => STYLE_LABELS[style]);
}

function deriveMbti(scores) {
  return SC.deriveMbti(scores);
}

function rank(scores) {
  return SC.rankCharacters(characters, scores, axisMax, styleMax);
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
    // Retry is enabled below, after this request has settled.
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
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

/* ===== roster ===== */
function renderRoster() {
  rosterGrid.innerHTML = characters.map(c => `
    <a class="roster-item" href="/characters/${encodeURIComponent(c.code)}/" data-code="${esc(c.code)}" aria-label="查看${esc(c.name)}详情">
      <div class="roster-avatar">${imgEl(c, 52)}</div>
      <span class="roster-name">${esc(c.name)}</span>
    </a>
  `).join("");

  rosterGrid.querySelectorAll(".roster-item").forEach(el => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const code = el.dataset.code;
      const char = characters.find(c => c.code === code);
      if (char) renderDetail(char);
    });
  });
}

/* ===== screens ===== */
function focusHeading(target) {
  const heading = target.querySelector("h1, h2");
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({preventScroll: true});
}

function showScreen(target, focus = true) {
  [screenHome, screenQuiz, screenDetail, screenResult, screenError].forEach(s =>
    s.classList.toggle("active", s === target)
  );
  window.scrollTo({ top: 0, behavior: "auto" });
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

function renderQuestion(focus = false) {
  const idx = state.answers.length;
  const q = questions[idx];
  const pct = (idx / totalQuestions) * 100;
  const track = progressFill.parentElement;
  progressCount.textContent = `第 ${idx + 1} / ${totalQuestions} 题`;
  progressFill.style.width = `${pct}%`;
  track.setAttribute("aria-valuemax", totalQuestions);
  track.setAttribute("aria-valuenow", idx);
  track.setAttribute("aria-valuetext", `已答 ${idx} 题，共 ${totalQuestions} 题`);
  const tipIdx = Math.min(PROGRESS_TIPS.length - 1, Math.floor(idx / 6));
  progressTip.textContent = PROGRESS_TIPS[tipIdx];
  questionIndex.textContent = `问题 ${idx + 1}`;
  questionTitle.textContent = q.title;
  backBtn.hidden = idx === 0;

  answersEl.innerHTML = q.answers.map((answer, i) =>
    `<button type="button" class="answer-btn" data-i="${i}">${esc(answer.text)}</button>`
  ).join("");
  answersEl.querySelectorAll(".answer-btn").forEach(button => {
    button.addEventListener("click", () => pickAnswer(idx, +button.dataset.i));
  });
  if (focus) focusHeading(screenQuiz);
}

function pickAnswer(question, answer) {
  if (!ready || isAnswering || question !== state.answers.length ||
      !screenQuiz.classList.contains("active") || !questions[question]?.answers[answer]) return;
  isAnswering = true;
  try {
    state.answers.push(answer);
    state.scores = scoreAnswers(state.answers);
    saveState();
    if (state.answers.length === totalQuestions) showPersonalResult();
    else renderQuestion(true);
  } finally {
    isAnswering = false;
  }
}

function goBack() {
  if (!ready || isAnswering || !screenQuiz.classList.contains("active") || !state.answers.length) return;
  state.answers.pop();
  state.scores = scoreAnswers(state.answers);
  saveState();
  renderQuestion(true);
}

function scoreAnswers(answers) {
  const scores = emptyScores();
  answers.forEach((answer, index) => {
    const values = questions[index].answers[answer].scores;
    for (const key of SCORE_KEYS) scores[key] += values[key] || 0;
  });
  return scores;
}

/* ===== show result (all dynamic content escaped) ===== */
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
    const mbtiGuess = deriveMbti(state.scores);
    const styleTags = topStyleLabels(state.scores);
    const shareUrl = `${location.origin}/share/${encodeURIComponent(primary.code)}/`;

    latestResult = { primary, secondary, matchRate, mbtiGuess, styleTags, shareUrl };
    document.title = `我是 ${primary.name} | CHTI`;

    const color = safeColor(primary.color, "#FFD0A0");
    resultCard.style.background = `linear-gradient(160deg, ${color}, #FFF6E5 70%, #FFF)`;
    resultCard.innerHTML = `
      <div class="result-badges">
        <span class="badge">${esc(primary.typeCode)}</span>
        <span class="badge">${esc(mbtiGuess)}</span>
        <span class="badge">趣味相似度 ${matchRate}/100</span>
      </div>
      <p class="result-eyebrow">角色卡抽出来了</p>
      <h2 class="result-name">你是 ${esc(primary.name)}</h2>
      <p class="result-title">${esc(primary.title)}</p>
      <p class="result-oneliner">${esc(primary.oneLiner)}</p>
      <div class="result-match">
        <span>${esc(primary.groupRole || "")}</span>
        <span>副卡：${esc(secondary.name)}</span>
      </div>
      <div class="result-image-wrap">
        <div class="result-image">${imgEl(primary, 140)}</div>
      </div>
    `;

    const posterColor = safeColor(primary.color, "#FFE6A0");
    posterEl.style.background =
      `radial-gradient(circle at top left, rgba(255,255,255,0.82), transparent 36%), ` +
      `linear-gradient(160deg, ${posterColor}, #FFF2DB)`;
    posterEl.innerHTML = `
      <div class="poster-head">
        <div class="poster-img">${imgEl(primary, 80)}</div>
        <div>
          <div class="poster-badges">
            <span class="poster-badge">${esc(primary.typeCode)}</span>
            <span class="poster-badge">${esc(mbtiGuess)}</span>
          </div>
          <p class="poster-title">${esc(primary.name)} · ${esc(primary.title)}</p>
        </div>
      </div>
      <p class="poster-copy">"${esc(primary.oneLiner)}"</p>
    `;

    evidenceList.innerHTML = (primary.evidence || []).map(e => `<li>${esc(e)}</li>`).join("");

    sbtIHeading.textContent = `${primary.sbtI} · ${primary.sbtIFull}`;
    sbtIReasonEl.textContent =
      `你的四维偏好更接近 ${mbtiGuess}，再叠加 ${styleTags.join(" / ")} 这组风格信号，因此最像 ${primary.name}。${primary.sbtIReason || ""}`;

    groupRole.textContent = primary.groupRole;
    todayRemark.textContent = primary.todayRemark;
    bestMatch.textContent = primary.bestMatch;
    worstMatch.textContent = primary.worstMatch;
    bestMatchReason.textContent = primary.bestMatchReason || "";
    worstMatchReason.textContent = primary.worstMatchReason || "";

    const d = primary.detail || {};
    traitSignature.textContent = d.signature || "";
    traitEnergy.textContent = d.energyLevel || "";
    traitStress.textContent = d.stressBehavior || "";

    renderDeputy(secondary);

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
  restartButton.setAttribute("aria-label", "重新测试");
  copyFeedback.textContent = "";
}

function fallbackResult() {
  latestResult = null;
  resultCard.innerHTML = `<h2 class="result-name">暂未生成结果</h2><p>可以点「再测一次」重新作答。</p>`;
  deputyCard.replaceChildren();
  deputyCard.hidden = true;
  copyButton.disabled = downloadButton.disabled = true;
  shareCopy.value = "";
  restartTop.hidden = false;
}

/* ===== deputy (escaped) ===== */
function renderDeputy(c) {
  deputyCard.className = "info-card deputy-card";
  deputyCard.innerHTML = `
    <span class="deputy-label">副结果卡</span>
    <div class="deputy-avatar">${imgEl(c, 64)}</div>
    <div>
      <div class="deputy-name"><b>${esc(c.typeCode)}</b> · <b>${esc(c.mbti)}</b> — ${esc(c.name)}</div>
      <div class="deputy-sub">${esc(c.title)}</div>
      <div class="deputy-one">${esc(c.oneLiner)}</div>
    </div>
  `;
}

/* ===== detail page ===== */
function updateDetailCTA() {
  const done = state.answers.length === totalQuestions;
  detailStartQuiz.textContent = done ? "查看我的结果" : state.answers.length ? "继续作答" : "开始测试";
}

function renderDetail(c) {
  const d = c.detail || {};
  const color = safeColor(c.color, "#FFD0A0");

  $("#detailHero").style.background = `linear-gradient(145deg, ${color}, #FFF2DB)`;
  $("#detailHero").innerHTML = `
    <div class="detail-hero-img">${imgEl(c, 100)}</div>
    <div class="detail-hero-content">
      <div class="detail-hero-badges">
        <span class="detail-hero-badge">${esc(c.typeCode)}</span>
        <span class="detail-hero-badge">${esc(c.mbti)}</span>
        <span class="detail-hero-badge">${esc(c.sbtI)} · ${esc(c.sbtIFull)}</span>
      </div>
      <h2 class="detail-hero-name">${esc(c.name)}</h2>
      <p class="detail-hero-title">${esc(c.title)}</p>
      <p class="detail-hero-oneliner">"${esc(c.oneLiner)}"</p>
    </div>
  `;

  $("#detailSbtITitle").textContent = `${c.sbtI} · ${c.sbtIFull}`;
  $("#detailSbtIReason").textContent = c.sbtIReason || "";
  $("#detailPersonality").textContent = d.personality || "";

  $("#detailAchievements").innerHTML = (d.achievements || [])
    .map(a => `<li>${esc(a)}</li>`).join("");

  $("#detailFunny").textContent = d.funnyAnalysis || "";
  $("#detailLikes").textContent = d.likes || "";
  $("#detailDislikes").textContent = d.dislikes || "";
  $("#detailStress").textContent = d.stressBehavior || "";
  $("#detailEnergy").textContent = d.energyLevel || "";
  $("#detailSignature").textContent = d.signature || "";
  $("#detailBest").textContent = c.bestMatch || "";
  $("#detailWorst").textContent = c.worstMatch || "";

  updateDetailCTA();
  showScreen(screenDetail);
}

/* ===== copy ===== */
async function copyResult() {
  try {
    await navigator.clipboard.writeText(shareCopy.value);
    copyFeedback.textContent = "文案已复制，微信里直接粘贴就行。";
  } catch {
    shareCopy.select();
    copyFeedback.textContent = "长按上面的文字手动复制。";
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
    posterOutput.scrollIntoView({block: "nearest"});
    posterImage.focus({preventScroll: true});
    return;
  }
  const result = latestResult;
  const generation = posterEpoch;
  downloadButton.disabled = true;
  copyFeedback.textContent = "正在生成海报…";
  try {
    const blob = await makePosterCanvas(result);
    // A real PNG <img> is long-pressable. The data URL helps iOS WeChat
    // where the system image menu may not save sandboxed blob URLs.
    const preview = isWeChat ? await posterDataUrl(blob).catch(() => "") : "";
    if (generation !== posterEpoch) return;
    const name = `chti-${result.primary.code.toLowerCase()}.png`;
    const url = URL.createObjectURL(blob);
    posterAsset = {blob, url, name};
    posterImage.src = preview || url;
    posterDownload.href = url;
    posterDownload.download = name;
    posterOutput.hidden = false;
    posterShare.hidden = isWeChat || !navigator.share || !navigator.canShare || typeof File !== "function";
    copyFeedback.textContent = isWeChat ? "海报已生成；长按下方图片可保存，也可尝试下载。" : "海报已生成，可下载 PNG 或长按图片。";
    posterOutput.scrollIntoView({block: "nearest"});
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

/* ===== canvas poster ===== */
async function makePosterCanvas({ primary, secondary, matchRate, mbtiGuess }) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1740;
  const ctx = canvas.getContext("2d");

  const color = safeColor(primary.color, "#FFD0A0");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1080, 1740);
  const grad = ctx.createLinearGradient(0, 0, 1080, 1740);
  grad.addColorStop(0, "rgba(255,255,255,0.88)");
  grad.addColorStop(1, "rgba(255,244,226,0.55)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1740);

  ctx.fillStyle = "rgba(255,255,255,0.82)";
  roundRect(ctx, 54, 54, 972, 1632, 46);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.94)";
  roundRect(ctx, 108, 172, 864, 420, 54);
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.78)";
  roundRect(ctx, 208, 224, 300, 300, 64);
  ctx.fill();

  if (primary.image) {
    try {
      const img = await loadImage(primary.image);
      ctx.drawImage(img, 232, 248, 252, 252);
    } catch {
      drawInitialsFallback(ctx, primary.name, 232, 248, 252);
    }
  } else {
    drawInitialsFallback(ctx, primary.name, 232, 248, 252);
  }

  drawPill(ctx, 548, 232, primary.typeCode, "#FFF4CE", "#4A3113");
  drawPill(ctx, 548, 316, mbtiGuess || primary.mbti, "#fff", "#4A3113");
  if (Number.isFinite(matchRate)) drawPill(ctx, 548, 400, `趣味相似度 ${matchRate}/100`, "#FFE2D4", "#4A3113");

  ctx.fillStyle = "#3F280F";
  ctx.font = "700 36px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillText("CHTI", 112, 116);

  ctx.fillStyle = "#4A3113";
  ctx.font = "800 66px -apple-system, 'PingFang SC', sans-serif";
  wrapText(ctx, secondary ? `你是 ${primary.name}` : primary.name, 112, 712, 856, 82);
  ctx.font = "700 48px -apple-system, 'PingFang SC', sans-serif";
  wrapText(ctx, primary.title, 112, 806, 856, 60);

  ctx.fillStyle = "#6D5536";
  ctx.font = "500 36px -apple-system, 'PingFang SC', sans-serif";
  wrapText(ctx, primary.oneLiner, 112, 926, 856, 52);

  ctx.fillStyle = "#FFF7ED";
  roundRect(ctx, 108, 1012, 864, 294, 42);
  ctx.fill();
  ctx.fillStyle = "#4A3113";
  ctx.font = "700 34px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillText(secondary ? "为什么像" : "角色特点", 148, 1076);
  ctx.font = "500 30px -apple-system, 'PingFang SC', sans-serif";
  wrapText(ctx, `1. ${(primary.evidence && primary.evidence[0]) || ""}`, 148, 1140, 780, 42);
  wrapText(ctx, `2. ${(primary.evidence && primary.evidence[1]) || ""}`, 148, 1218, 780, 42);
  wrapText(ctx, `3. ${(primary.evidence && primary.evidence[2]) || ""}`, 148, 1296, 780, 42);

  ctx.fillStyle = "#FFF7ED";
  roundRect(ctx, 108, 1348, secondary ? 414 : 864, 192, 36);
  if (secondary) roundRect(ctx, 558, 1348, 414, 192, 36);
  ctx.fill();
  ctx.fillStyle = "#7E6143";
  ctx.font = "600 24px -apple-system, 'PingFang SC', sans-serif";
  ctx.fillText("群聊职位", 144, 1406);
  if (secondary) ctx.fillText("副结果卡", 594, 1406);
  ctx.fillStyle = "#40280F";
  ctx.font = "700 32px -apple-system, 'PingFang SC', sans-serif";
  wrapText(ctx, primary.groupRole, 144, 1460, 342, 40);
  if (secondary) wrapText(ctx, `${secondary.name} · ${secondary.typeCode}`, 594, 1460, 342, 40);

  ctx.fillStyle = "#7E6143";
  ctx.font = "500 28px -apple-system, 'PingFang SC', sans-serif";
  wrapText(ctx, secondary ? `测出来了，我这次抽到的是 ${primary.name}。` : `好友分享的角色卡 · ${primary.name}`, 112, 1616, 856, 40);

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
  ctx.font = `700 ${size * 0.36}px -apple-system, 'PingFang SC', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name.slice(0, 2), x + size / 2, y + size / 2);
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

function drawPill(ctx, x, y, text, bg, color) {
  ctx.font = "700 28px -apple-system, 'PingFang SC', sans-serif";
  const w = ctx.measureText(text).width + 42;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, 54, 27);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x + 21, y + 35);
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const chars = Array.from(text || "");
  let line = "";
  let ly = y;
  chars.forEach(ch => {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, ly);
      line = ch;
      ly += lineH;
    } else {
      line = test;
    }
  });
  if (line) ctx.fillText(line, x, ly);
}

function roundRect(ctx, x, y, w, h, r) {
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
  resumeCount.textContent = String(count);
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
  sharedCode = "";
  hashReturnScreen = null;
  forgetSaved();
  state.answers = [];
  state.scores = emptyScores();
  clearPoster();
  latestResult = null;
  copyFeedback.textContent = "";
  document.title = "CHTI · 测你像哪个 Chiikawa 角色";
  try { history.replaceState(null, "", HOME_PATH); } catch {}
  restartTop.hidden = true;
  updateResume();
  onStart();
}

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
  document.title = "CHTI · 测你像哪个 Chiikawa 角色";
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
  const styleTags = [];
  const shareUrl = `${location.origin}/share/${encodeURIComponent(primary.code)}/`;

  latestResult = {primary, secondary: null, matchRate: null, mbtiGuess, styleTags, shareUrl};
  document.title = `${primary.name}的分享角色卡 | CHTI`;
  restartButton.textContent = "我也测测";
  restartButton.setAttribute("aria-label", "我也测测");

  const color = safeColor(primary.color, "#FFD0A0");
  resultCard.style.background = `linear-gradient(160deg, ${color}, #FFF6E5 70%, #FFF)`;
  resultCard.innerHTML = `
    <div class="result-badges">
      <span class="badge">${esc(primary.typeCode)}</span>
      <span class="badge">${esc(mbtiGuess)}</span>
    </div>
    <p class="result-eyebrow">好友分享的结果卡</p>
    <h2 class="result-name">${esc(primary.name)}</h2>
    <p class="result-title">${esc(primary.title)}</p>
    <p class="result-oneliner">${esc(primary.oneLiner)}</p>
    <div class="result-match">
      <span>${esc(primary.groupRole || "")}</span>
    </div>
    <div class="result-image-wrap">
      <div class="result-image">${imgEl(primary, 140)}</div>
    </div>
  `;

  const posterColor = safeColor(primary.color, "#FFE6A0");
  posterEl.style.background =
    `radial-gradient(circle at top left, rgba(255,255,255,0.82), transparent 36%), ` +
    `linear-gradient(160deg, ${posterColor}, #FFF2DB)`;
  posterEl.innerHTML = `
    <div class="poster-head">
      <div class="poster-img">${imgEl(primary, 80)}</div>
      <div>
        <div class="poster-badges">
          <span class="poster-badge">${esc(primary.typeCode)}</span>
          <span class="poster-badge">${esc(mbtiGuess)}</span>
        </div>
        <p class="poster-title">${esc(primary.name)} · ${esc(primary.title)}</p>
      </div>
    </div>
    <p class="poster-copy">"${esc(primary.oneLiner)}"</p>
  `;

  evidenceList.innerHTML = (primary.evidence || []).map(e => `<li>${esc(e)}</li>`).join("");
  sbtIHeading.textContent = `${primary.sbtI} · ${primary.sbtIFull}`;
  sbtIReasonEl.textContent = primary.sbtIReason || "";
  groupRole.textContent = primary.groupRole || "";
  todayRemark.textContent = primary.todayRemark || "";
  bestMatch.textContent = primary.bestMatch || "";
  worstMatch.textContent = primary.worstMatch || "";
  bestMatchReason.textContent = "";
  worstMatchReason.textContent = "";
  const d = primary.detail || {};
  traitSignature.textContent = d.signature || "";
  traitEnergy.textContent = d.energyLevel || "";
  traitStress.textContent = d.stressBehavior || "";
  deputyCard.replaceChildren();
  deputyCard.hidden = true;

  shareCopy.value =
    `好友分享来了一个 ${primary.name} 的结果卡。\n` +
    `你也去测测，看你会抽到谁：${shareUrl}`;

  restartTop.hidden = false;
  showScreen(screenResult);
}

/* ===== go ===== */
init();

})();
