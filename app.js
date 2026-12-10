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
const COMPANION_TIPS = {
  CHII: ["一起慢慢来。", "已经走了不少啦。", "快到啦，我还在这里。", "最后几题，选你心里那个。"],
  HACH: ["跟着第一感觉选就好。", "进度不错，一起往下走吧！", "越来越接近角色卡啦！", "马上就能看到结果了。"],
  USAG: ["呀哈！出发！", "乌拉！继续！", "冲呀，就剩一点啦！", "呀哈！最后几步！"]
};
const COMPANION_NAMES = { CHII: "吉伊卡哇", HACH: "小八", USAG: "兔兔" };
const FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', sans-serif";
const FONT_NUM = "'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', system-ui, sans-serif";
const FONT_SERIF = "'Songti SC', 'STSong', 'Noto Serif SC', 'Noto Serif CJK SC', 'Source Han Serif SC', serif";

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
let quizArtSeed = Math.floor(Math.random() * 4294967296);
let quizArtSequence = [];
let quizArtPlan = null;
let previousQuizArtFirst = "";
let stickerInventory = [];
let stickerRequest = null;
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
const companionPicker = $("#companionPicker");
const companionChoices = [...companionPicker.querySelectorAll("input")];
const resumeCount  = $("#resumeCount");
const resumeFill   = $("#resumeFill");
const resumeContinueBtn = $("#resumeContinue");
const resumeRestartBtn  = $("#resumeRestart");
const progressCount  = $("#progressCount");
const islandChapterName = $("#islandChapterName");
const islandSpeaker = $("#islandSpeaker");
const islandChapterLine = $("#islandChapterLine");
const islandQuizProp = $("#islandQuizProp");
const quizCompanion  = $("#quizCompanion");
const progressFill   = $("#progressFill");
const questionScene  = $("#questionScene");
const questionIndex  = $("#questionIndex");
const questionTitle  = $("#questionTitle");
const questionArt    = $("#questionArt");
const questionSource = $("#questionSource");
const questionPhoto   = $("#questionPhoto");
const answersEl      = $("#answers");
const backBtn        = $("#backBtn");
const resultCard     = $("#resultCard");
const resultCompanion = $("#resultCompanion");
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

// 192 px thumbnails of each character's displayed art (scripts/make-thumbs.py),
// for slots up to 80 px; a failed thumbnail falls back to the full image.
function thumbPath(c) {
  return /^[A-Z0-9]{4}$/.test(c?.code || "") ? safeImagePath(`images/thumbs/${c.code.toLowerCase()}-v1.webp`) : "";
}

function imgEl(c, size, eager = false) {
  const text = esc(String(c.name).slice(0, 2));
  const style = `--character-fallback-size:${Math.round(size * 0.3)}px`;
  if (!c.image) return `<span class="character-fallback" style="${style}">${text}</span>`;
  const thumb = size <= 80 ? thumbPath(c) : "";
  // Thumbnails fall back to the full image, cutouts to the original artwork.
  const backup = thumb ? c.image : c.originalImage !== c.image ? c.originalImage : "";
  const fallback = backup ? ` data-original-image="${esc(backup)}"` : "";
  return `<img class="character-art" src="${esc(thumb || c.image)}"${fallback} alt="${esc(c.name)}" width="${size}" height="${size}" ` +
    `${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer" style="${style}" data-fallback="${text}">`;
}

function artEl(c, size, eager = false) {
  return `<span class="art" style="--size:${size}px;--tint:${safeColor(c.color, "#FFD0A0")}">${imgEl(c, size, eager)}</span>`;
}

function selectedCompanion() {
  return companionChoices.find(choice => choice.checked) || companionChoices[0];
}

function renderCompanion(element) {
  const choice = selectedCompanion();
  const name = COMPANION_NAMES[choice.value];
  if (element.dataset.code !== choice.value) {
    const image = element.querySelector("img");
    image.src = choice.parentElement.querySelector("img").src;
    if (element === quizCompanion) image.alt = `答题搭档：${name}`;
    image.hidden = false;
    element.dataset.code = choice.value;
  }
  return choice.value;
}

function replaceFailedImage(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.matches(".character-art")) return;
  if (image.dataset.originalImage) {
    const original = image.dataset.originalImage;
    delete image.dataset.originalImage;
    image.src = original;
    return;
  }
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
  companionPicker.addEventListener("change", saveState);
  // A switch to the result screen cancels the animation instead of ending it.
  for (const type of ["animationend", "animationcancel"]) {
    quizCompanion.addEventListener(type, (event) => {
      if (event.animationName === "companion-reaction" && event.target.matches(".companion-avatar")) {
        quizCompanion.classList.remove("is-reacting");
      }
    });
  }
  restartTop.addEventListener("click", () => { if (!sharedCode) startFresh(); });
  restartButton.addEventListener("click", () => {
    if (!sharedCode) { startFresh(); return; }
    try { history.replaceState(null, "", HOME_PATH); } catch {}
    hashReturnScreen = null;
    onHashChange();
    if (!state.answers.length) onStart();
  });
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
  void loadStickerInventory();
  startButton.disabled = errorRetry.disabled = true;
  try {
    const cutouts = readCutoutInventory();
    await loadData();
    // image-cutouts.json is preloaded, so it is normally in hand by now. Apply it
    // before anything renders; a late copy updates already rendered images.
    const pending = Symbol("pending");
    const early = await Promise.race([cutouts, new Promise(resolve => setTimeout(resolve, 400, pending))]);
    if (early === pending) void cutouts.then(applyCutoutInventory);
    else applyCutoutInventory(early);
    renderRoster();
    ready = true;
    if (new URLSearchParams(location.search).get("quiz") === "new") {
      restoreCompanionChoice();
      startFresh();
    } else {
      const fromFriend = new URLSearchParams(location.search).get("quiz") === "try";
      restoreState();
      if (fromFriend) {
        try { history.replaceState(null, "", HOME_PATH); } catch {}
      }
      if (!handleHash()) {
        if (fromFriend && !state.answers.length) { onStart(); return; }
        if (state.answers.length === totalQuestions) showPersonalResult();
        else showScreen(screenHome, false);
      }
    }
  } catch (error) {
    console.error("Failed to load quiz data", error);
    ready = false;
    showScreen(screenError);
  } finally {
    companionPicker.disabled = startButton.disabled = !ready;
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

// Optional sticker data never prevents starting or retrying the quiz.
function loadStickerInventory() {
  if (stickerRequest || !window.QuizArt) return stickerRequest;
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 3500);
  stickerRequest = fetch("quiz-stickers-v1.json", {signal: controller.signal})
    .then(response => response.ok ? response.json() : null)
    .then(manifest => {
      stickerInventory = window.QuizArt.normalizeStickerManifest(manifest);
      upgradeRoleOnlyPlan();
    })
    .catch(() => {})
    .finally(() => { clearTimeout(deadline); stickerRequest = null; });
  return stickerRequest;
}

// An attempt that started before the manifest arrived (e.g. ?quiz=new) gets stickers
// as long as nothing has been answered yet; answered attempts keep their art.
function upgradeRoleOnlyPlan() {
  if (!ready || pendingPick || !stickerInventory.length || !quizArtPlan || state.answers.length) return;
  if (quizArtPlan.ids.some(id => id.startsWith("s:"))) return;
  quizArtPlan = null;
  if (screenQuiz.classList.contains("active")) renderQuestion();
  saveState();
}

async function readCutoutInventory() {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch("image-cutouts.json", {signal: controller.signal});
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(deadline);
  }
}

function applyCutoutInventory(cutouts) {
  if (!cutouts || typeof cutouts !== "object" || Array.isArray(cutouts)) return;
  for (const c of characters) {
    const src = safeImagePath(cutouts[c.code]);
    if (!src) continue;
    c.image = src;
    // Update images already on screen in place (roster, result, preview, detail).
    for (const image of document.querySelectorAll("img.character-art")) {
      if (image.getAttribute("src") === c.originalImage) {
        if (c.originalImage !== src) image.dataset.originalImage = c.originalImage;
        image.src = src;
      } else if (image.dataset.originalImage === c.originalImage && thumbPath(c) === image.getAttribute("src")) {
        image.dataset.originalImage = src; // A thumbnail already shows the cutout.
      }
    }
  }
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
    characters = cData.characters.map(c => ({
      ...c,
      typeCode: c.typeCode || c.sbtI,
      image: safeImagePath(imageMap[c.code]),
      originalImage: safeImagePath(imageMap[c.code])
    }));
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
  if (!stickerInventory.length) void loadStickerInventory(); // Retry after a slow or failed first load.
  if (state.answers.length === totalQuestions) {
    showPersonalResult();
    return;
  }
  renderQuestion();
  saveState();
  showScreen(screenQuiz);
}

/* ===== quiz ===== */
function ensureQuizArtPlan(art, rolesOnly = false) {
  if (!quizArtSequence.length) {
    quizArtSequence = art.createArtSequence(characters, totalQuestions, quizArtSeed);
  }
  if (!quizArtPlan) {
    quizArtPlan = art.createStickerPlan(rolesOnly ? [] : stickerInventory,
      quizArtSequence, totalQuestions, quizArtSeed, previousQuizArtFirst);
  }
}

function renderQuestionArt(index, id) {
  if (!questionArt || !window.QuizArt) return;
  const { scene, source } = window.QuizArt.getQuestionScene(id);
  questionArt.dataset.scene = scene;
  questionPhoto.hidden = id !== 19;
  if (questionPhoto.hidden) questionPhoto.open = false;
  questionSource.hidden = !source;
  if (source) {
    questionSource.href = source.url;
    questionSource.textContent = source.label;
  } else {
    questionSource.removeAttribute("href");
    questionSource.textContent = "";
  }
  const art = window.QuizArt;
  ensureQuizArtPlan(art);
  const idForSlot = quizArtPlan.ids[index] || "";
  if (questionArt.dataset.artSlot === idForSlot && questionArt.dataset.artIndex === String(index)) return;
  questionArt.replaceChildren();
  questionArt.dataset.artSlot = idForSlot;
  questionArt.dataset.artIndex = String(index);
  const role = idForSlot.startsWith("r:") ? characters.find(c => c.code === idForSlot.slice(2)) : quizArtSequence[index];
  questionArt.dataset.code = role?.code || "";
  const curated = idForSlot.startsWith("s:") ? safeImagePath(art.displayStickerPath(idForSlot.slice(2))) : "";
  const choices = [...new Set([curated, thumbPath(role), role?.image, role?.originalImage].filter(Boolean))];

  function nextImage() {
    const src = choices.shift();
    if (!src) return; // Preserve the scene backdrop instead of showing a broken image.
    const image = document.createElement("img");
    image.alt = "";
    image.width = 64;
    image.height = 64;
    image.decoding = "async";
    let timeout;
    function fallback() {
      clearTimeout(timeout);
      if (image.parentElement !== questionArt) return; // This slot is no longer active.
      image.remove();
      nextImage();
    }
    image.addEventListener("error", fallback, {once: true});
    image.addEventListener("load", () => { clearTimeout(timeout); }, {once: true});
    questionArt.appendChild(image);
    if (src === curated) timeout = setTimeout(fallback, 6000);
    image.src = src;
  }
  nextImage();
}

function renderIslandChapter(index, id) {
  const companion = renderCompanion(quizCompanion);
  const art = window.QuizArt;
  const chapter = art?.getIslandChapter(index, totalQuestions);
  const postcard = art?.getQuestionPostcard?.(id);
  const flag = String(id);
  if (quizCompanion.dataset.postcard === flag) return;
  quizCompanion.dataset.postcard = flag;
  screenQuiz.dataset.islandChapter = chapter?.key || "";
  const chapters = ["dock", "shore", "reef", "starlight"];
  const ordinal = chapter ? chapters.indexOf(chapter.key) + 1 : 0;
  islandChapterName.textContent = ordinal > 0 ? `岛上第 ${ordinal} 站 · ${chapter.name}` : "";
  islandSpeaker.textContent = postcard?.speaker || "";
  const tips = COMPANION_TIPS[companion];
  // Postcards carry the story; companion tips only fill a question without one.
  islandChapterLine.textContent = postcard?.line || tips[Math.floor(index / totalQuestions * tips.length)] || chapter?.line || "";
  islandQuizProp.replaceChildren();
  const src = safeImagePath(postcard?.image);
  if (!src) return;
  const image = document.createElement("img");
  image.alt = "";
  image.width = 184;
  image.height = 184;
  image.decoding = "async";
  image.addEventListener("load", () => image.classList.add("is-ready"), {once: true});
  image.addEventListener("error", () => image.remove(), {once: true});
  islandQuizProp.appendChild(image);
  image.src = src;
}

function renderQuestion(focus = false) {
  cancelPendingPick();
  const idx = state.answers.length;
  const q = questions[idx];
  const track = progressFill.parentElement;
  progressCount.innerHTML = `第 <b>${idx + 1}</b> / ${totalQuestions} 题`;
  progressFill.style.transform = `scaleX(${idx / totalQuestions})`;
  track.setAttribute("aria-valuemax", totalQuestions);
  track.setAttribute("aria-valuenow", idx);
  track.setAttribute("aria-valuetext", `已答 ${idx} 题，共 ${totalQuestions} 题`);
  renderIslandChapter(idx, q.id);
  const scene = typeof q.scene === "string" ? q.scene.trim() : "";
  questionScene.hidden = !scene;
  questionScene.textContent = scene;
  questionIndex.textContent = `Q${String(idx + 1).padStart(2, "0")}`;
  questionTitle.textContent = q.title;
  renderQuestionArt(idx, q.id);
  backBtn.hidden = idx === 0;

  answersEl.classList.remove("is-busy");
  answersEl.innerHTML = q.answers.map((answer, i) =>
    `<button type="button" class="answer-btn" data-q="${idx}" data-i="${i}">` +
    `<span class="answer-key" aria-hidden="true">${"ABCD"[i] || i + 1}</span><span>${esc(answer.text)}</span></button>`
  ).join("");

  if (focus) {
    // Real navigation is the only scroll on answer changes; do it before focus
    // so older iOS versions cannot initiate a competing focus scroll.
    if (window.scrollY > 12 || window.scrollX !== 0) window.scrollTo(0, 0);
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
  quizCompanion.classList.remove("is-reacting");
  void quizCompanion.offsetWidth; // Restart the reaction for quick consecutive answers.
  quizCompanion.classList.add("is-reacting");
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
    renderQuestion(true);
  }
}

function goBack() {
  if (!ready || !screenQuiz.classList.contains("active") || !state.answers.length) return;
  cancelPendingPick();
  state.answers.pop();
  state.scores = scoreAnswers(state.answers);
  saveState();
  renderQuestion(true);
}

function onKey(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (!screenQuiz.classList.contains("active")) return;
  if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]")) return;
  const n = "1234".indexOf(e.key);
  const letter = "abcd".indexOf(e.key.toLowerCase());
  const index = n >= 0 ? n : letter;
  if (index >= 0) {
    if (e.repeat) { e.preventDefault(); return; }
    const button = answersEl.querySelectorAll(".answer-btn")[index];
    if (button) { e.preventDefault(); button.focus({preventScroll: true}); tapAnswer(button); }
  } else if (e.key === "Backspace" || e.key === "ArrowLeft") {
    if (e.repeat) { e.preventDefault(); return; }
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
    <div class="r-hero-foot">
      <p class="r-meta">
        <span class="code" title="人格编码">${esc(c.typeCode)}</span><span class="code" title="MBTI">${esc(c.mbti)}</span>${c.groupRole ? `<span>${esc(c.groupRole)}</span>` : ""}
      </p>
      ${Number.isFinite(score) ? `<p class="r-score"><span class="r-score-num">${score}<small>%</small></span><span class="r-score-cap">相似度</span></p>` : ""}
    </div>`;
}

function setTint(el, c) {
  el.style.setProperty("--tint", safeColor(c.color, "#FFD0A0"));
}

/* The character colour tints the whole screen (hero, meters, list numerals). */
function setScreenTint(screen, c) {
  setTint(screen, c);
}

function axisLeanText(v, axis) {
  const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
  const pct = Math.round(50 + Math.abs(v) * 50);
  if (Math.abs(v) < 0.02) return { label: "均衡", pct: 50, letter: "" };
  return v > 0 ? { label: pn, pct, letter: pl } : { label: nn, pct, letter: nl };
}

function renderAxes(values, title, code) {
  axesCard.hidden = !values;
  if (!values) return;
  axesTitle.innerHTML = `${esc(title)}${code ? `<span class="label-note code">${esc(code)}</span>` : ""}`;
  axesList.innerHTML = axesMarkup(values);
}

function axesMarkup(values) {
  return AXES.map((axis, i) => {
    const v = values[i];
    const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
    const lean = axisLeanText(v, axis);
    const leftOn = v >= 0.02, rightOn = v <= -0.02;
    const mag = leftOn || rightOn ? Math.abs(v).toFixed(3) : "0";
    return `
      <div class="axis" role="img" aria-label="${esc(pn)}与${esc(nn)}：偏${esc(lean.label)} ${lean.pct}%">
        <div class="axis-labels" aria-hidden="true">
          <span class="axis-pole left${leftOn ? " on" : ""}"><span class="code">${pl}</span>${pn}</span>
          ${leftOn || rightOn ? `<span class="axis-pct">${lean.pct}<small>%</small></span>` : `<span class="axis-pct mid">均衡</span>`}
          <span class="axis-pole right${rightOn ? " on" : ""}">${nn}<span class="code">${nl}</span></span>
        </div>
        <div class="axis-track" aria-hidden="true"><span class="axis-fill${v > 0 ? " left" : ""}" style="--v:${mag}"></span><span class="axis-knob" style="--v:${mag};--d:${v > 0 ? -1 : 1}"></span></div>
      </div>`;
  }).join("");
}

function renderStyleTags(tags) {
  styleTagsEl.innerHTML = tags.map((t, i) => `<span class="chip${i === 0 ? " chip-accent" : ""}">${esc(t)}</span>`).join("");
  styleTagsEl.hidden = !tags.length;
}

function renderCommon(c) {
  evidenceList.innerHTML = (c.evidence || []).map(e => `<li>${esc(e)}</li>`).join("");
  sbtIHeading.innerHTML = `<span class="code">${esc(c.sbtI)}</span><span>${esc(c.sbtIFull)}</span>`;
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

function renderTripKeepsake() {
  const stamp = resultCompanion.querySelector(".island-result-stamp");
  const cards = quizArtPlan?.ids.filter(id => id.startsWith("s:")) || [];
  const pick = cards.length ? cards[quizArtSeed % cards.length].slice(2) : "";
  const src = safeImagePath(window.QuizArt?.displayStickerPath(pick));
  if (stamp.dataset.keepsake === pick) return;
  stamp.dataset.keepsake = pick;
  stamp.classList.remove("is-custom-keepsake");
  stamp.replaceChildren();
  if (!src) return;
  const image = new Image(42, 42);
  image.alt = "";
  image.decoding = "async";
  image.addEventListener("load", () => {
    if (stamp.dataset.keepsake !== pick) return;
    stamp.append(image);
    stamp.classList.add("is-custom-keepsake");
  }, {once: true});
  image.src = src;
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

    setScreenTint(screenResult, primary);
    resultCard.innerHTML = heroHtml(primary, { eyebrow: "你的角色卡", pre: "你是", name: primary.name, score: matchRate, headingId: "resultName" });
    const companion = renderCompanion(resultCompanion);
    $("#resultCompanionText").textContent = `${COMPANION_NAMES[companion]}陪你答完了 ${totalQuestions} 题。小船靠岸啦，把这张角色卡和岛上的回忆一起带回家。`;
    renderTripKeepsake();
    resultCompanion.hidden = false;
    renderAxes(axes, "你的四维倾向", mbtiGuess);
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
  resultCompanion.hidden = true;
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
  setTint(deputyCard, c);
  deputyCard.innerHTML = `
    <h3 class="card-label">副卡${Number.isFinite(score) ? `<span class="label-note">相似度 <b class="deputy-score">${score}%</b></span>` : ""}</h3>
    <div class="deputy">
      ${artEl(c, 72)}
      <div>
        <div class="deputy-name">${esc(c.name)}<span class="code">${esc(c.typeCode)} · ${esc(c.mbti)}</span></div>
        <div class="deputy-sub">${esc(c.title)}</div>
        <div class="deputy-one">${esc(c.oneLiner)}</div>
      </div>
    </div>`;
}

/* ===== detail page ===== */
function updateDetailCTA() {
  const done = state.answers.length === totalQuestions;
  detailStartQuiz.textContent = done ? "查看我的结果" : state.answers.length ? "继续作答" : "开始测试";
}

function detailCard(label, body, cls = "card-text", labelHtml = esc(label)) {
  return body ? `<section class="card"><h3 class="card-label">${labelHtml}</h3><p class="${cls}">${esc(body)}</p></section>` : "";
}

function renderDetail(c) {
  const d = c.detail || {};
  setScreenTint(screenDetail, c);
  detailHero.innerHTML = heroHtml(c, { eyebrow: "角色档案", name: c.name, score: NaN, headingId: "detailName" });
  const achievements = (d.achievements || []).map(a => `<li>${esc(a)}</li>`).join("");
  const axes = profileAxes(c);
  detailBody.innerHTML =
    (axes ? `<section class="card sheet"><h3 class="card-label">${esc(c.name)} 的四维画像<span class="label-note code">${esc(c.mbti)}</span></h3><div class="axes">${axesMarkup(axes)}</div></section>` : "") +
    detailCard("", c.sbtIReason, "card-text", `<span class="code">${esc(c.sbtI)}</span><span>是什么 · ${esc(c.sbtIFull)}</span>`) +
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

function revealPoster() {
  // Align to the preview instead of centering a child taller than the iPhone viewport.
  posterImage.scrollIntoView({block: "start", inline: "nearest", behavior: "auto"});
  posterImage.focus({preventScroll: true});
}

async function exportPoster() {
  if (!latestResult) return;
  if (posterAsset) {
    revealPoster();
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
    revealPoster();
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

/* ===== canvas poster (always light theme, matches the paper + ink system) ===== */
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
  const W = 1080, X = 84, CW = W - X * 2, MID = W / 2;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = 2600;
  const ctx = canvas.getContext("2d");
  const tint = safeColor(primary.color, "#FFD0A0");
  const paper = "#FAF6EF", ink = "#28211B", ink2 = "#5A5047", ink3 = "#74685D";
  const rule = "rgba(40,33,27,0.12)", track = "#E8E0D3", accent = "#E05876";
  const wash = mixRgb(tint, paper, 0.26);
  const plate = mixRgb(tint, "#FFFCF6", 0.16);
  const strong = mixRgb(tint, "#3A2E25", 0.42);
  const tintInk = mixRgb(tint, "#3A2E25", 0.28);
  const tintRule = mixRgb(tint, paper, 0.5);
  const own = !!secondary;

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, canvas.height);

  // masthead
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(X + 9, 92, 9, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, "CHTI", X + 34, 103, { font: `800 30px ${FONT_NUM}`, color: ink, spacing: 6 });
  drawText(ctx, own ? "我的 Chiikawa 角色卡" : "好友分享的角色卡", W - X, 102,
    { font: `600 26px ${FONT}`, color: ink3, align: "right", spacing: 2 });

  // character card
  const top = 152, plateSize = 384, plateY = top + 64;
  const nameY = plateY + plateSize + 178;
  const titleY = nameY + 70;
  const panelH = titleY + 64 - top;
  ctx.fillStyle = wash;
  roundRect(ctx, X, top, CW, panelH, 48);
  ctx.fill();
  ctx.strokeStyle = tintRule;
  ctx.lineWidth = 2;
  roundRect(ctx, X + 1, top + 1, CW - 2, panelH - 2, 47);
  ctx.stroke();

  const plateX = MID - plateSize / 2;
  ctx.save();
  ctx.shadowColor = "rgba(56,38,20,0.16)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = plate;
  roundRect(ctx, plateX, plateY, plateSize, plateSize, plateSize * 0.3);
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, plateX, plateY, plateSize, plateSize, plateSize * 0.3);
  ctx.clip();
  const box = plateSize * 0.76, bx = MID - box / 2, by = plateY + (plateSize - box) / 2;
  try {
    const img = await loadImage(primary.image);
    const fit = Math.min(box / img.naturalWidth, box / img.naturalHeight);
    const w = img.naturalWidth * fit, h = img.naturalHeight * fit;
    ctx.drawImage(img, MID - w / 2, by + (box - h) / 2, w, h);
  } catch {
    drawInitialsFallback(ctx, primary.name, bx, by, box);
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(40,33,27,0.07)";
  ctx.lineWidth = 2;
  roundRect(ctx, plateX + 1, plateY + 1, plateSize - 2, plateSize - 2, plateSize * 0.3);
  ctx.stroke();

  drawText(ctx, own ? "我抽到的是" : "TA 抽到的是", MID, plateY + plateSize + 74,
    { font: `600 30px ${FONT}`, color: tintInk, align: "center", spacing: 4 });
  ctx.textAlign = "center";
  ctx.fillStyle = ink;
  fitFont(ctx, primary.name, 800, 100, CW - 120, 56);
  ctx.fillText(primary.name, MID, nameY);
  ctx.fillStyle = ink2;
  ctx.font = `500 34px ${FONT}`;
  wrapText(ctx, primary.title || "", MID, titleY, CW - 120, 44, 1);
  ctx.textAlign = "start";

  // stats row: code · MBTI · similarity
  let y = top + panelH + 56;
  const stats = [["人格编码", primary.typeCode, "code"], ["MBTI", mbtiGuess || primary.mbti, "code"]];
  if (Number.isFinite(matchRate)) stats.push(["相似度", String(matchRate), "score"]);
  const colW = CW / stats.length;
  stats.forEach(([label, value, kind], i) => {
    const cx = X + colW * i + colW / 2;
    if (i) {
      ctx.fillStyle = rule;
      ctx.fillRect(X + colW * i - 1, y + 6, 2, 92);
    }
    drawText(ctx, label, cx, y + 26, { font: `600 24px ${FONT}`, color: ink3, align: "center", spacing: 3 });
    if (kind === "score") {
      ctx.font = `300 72px ${FONT_NUM}`;
      const nw = ctx.measureText(value).width;
      ctx.font = `500 30px ${FONT_NUM}`;
      const pw = ctx.measureText("%").width + 4;
      const sx = cx - (nw + pw) / 2;
      drawText(ctx, value, sx, y + 100, { font: `300 72px ${FONT_NUM}`, color: ink, spacing: -2 });
      drawText(ctx, "%", sx + nw + 4, y + 100, { font: `500 30px ${FONT_NUM}`, color: ink2 });
    } else {
      drawText(ctx, value || "", cx, y + 96, { font: `600 46px ${FONT_NUM}`, color: ink, align: "center", spacing: 7 });
    }
  });
  y += 128;
  ctx.fillStyle = rule;
  ctx.fillRect(X, y, CW, 2);

  // one-liner
  y += 92;
  ctx.textAlign = "center";
  ctx.fillStyle = ink;
  ctx.font = `600 42px ${FONT_SERIF}`;
  y = wrapText(ctx, `“${primary.oneLiner || ""}”`, MID, y, CW - 40, 64, 2);
  ctx.textAlign = "start";
  y += 64;

  // four-axis instrument
  if (axes) {
    y = sectionLabel(ctx, own ? `四维倾向 · ${mbtiGuess}` : "四维画像", X, y, ink3, rule, CW);
    const gap = 72, aw = (CW - gap) / 2;
    AXES.forEach((axis, i) => {
      const v = axes[i];
      const ax = X + (i % 2) * (aw + gap), ay = y + Math.floor(i / 2) * 118;
      const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
      const lean = axisLeanText(v, axis);
      const leftOn = v >= 0.02, rightOn = v <= -0.02;
      drawText(ctx, `${pl} ${pn}`, ax, ay + 30, { font: `${leftOn ? 700 : 500} 27px ${FONT}`, color: leftOn ? ink : ink3 });
      drawText(ctx, `${nn} ${nl}`, ax + aw, ay + 30, { font: `${rightOn ? 700 : 500} 27px ${FONT}`, color: rightOn ? ink : ink3, align: "right" });
      drawText(ctx, leftOn || rightOn ? `${lean.pct}%` : "均衡", ax + aw / 2, ay + 31,
        { font: leftOn || rightOn ? `600 30px ${FONT_NUM}` : `600 26px ${FONT}`, color: ink, align: "center" });
      const ty = ay + 62, half = aw / 2, len = (leftOn || rightOn) ? Math.abs(v) * half : 0;
      ctx.fillStyle = track;
      roundRect(ctx, ax, ty, aw, 10, 5);
      ctx.fill();
      if (len > 0) {
        ctx.fillStyle = strong;
        roundRect(ctx, v > 0 ? ax + half - len : ax + half, ty, Math.max(len, 10), 10, 5);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(116,104,93,0.55)";
      ctx.fillRect(ax + half - 1, ty - 8, 2, 26);
      const kx = ax + half + (v > 0 ? -len : len);
      ctx.beginPath();
      ctx.arc(kx, ty + 5, 12, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFDF9";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = strong;
      ctx.stroke();
    });
    y += 2 * 118 + 36;
  }

  // evidence
  const ev = (primary.evidence || []).slice(0, 3);
  if (ev.length) {
    y = sectionLabel(ctx, own ? "为什么像" : "角色特点", X, y, ink3, rule, CW);
    ev.forEach((item, i) => {
      if (i) {
        ctx.fillStyle = rule;
        ctx.fillRect(X + 72, y - 4, CW - 72, 2);
      }
      drawText(ctx, String(i + 1).padStart(2, "0"), X, y + 42, { font: `600 26px ${FONT_NUM}`, color: tintInk, spacing: 2 });
      ctx.fillStyle = ink;
      ctx.font = `500 31px ${FONT}`;
      y = wrapText(ctx, item, X + 72, y + 42, CW - 72, 46, 2) + 30;
    });
    y += 20;
  }

  // closing pair
  const tiles = [["群聊职位", primary.groupRole || ""]];
  if (secondary) tiles.push(["副卡", `${secondary.name} · ${secondary.typeCode}`]);
  else if (styleTags && styleTags.length) tiles.push(["风格", styleTags.join(" / ")]);
  ctx.fillStyle = rule;
  ctx.fillRect(X, y, CW, 2);
  const tw = CW / tiles.length;
  tiles.forEach(([label, value], i) => {
    const tx = X + i * tw + (i ? 40 : 0);
    if (i) {
      ctx.fillStyle = rule;
      ctx.fillRect(X + i * tw, y + 34, 2, 104);
    }
    drawText(ctx, label, tx, y + 72, { font: `600 24px ${FONT}`, color: ink3, spacing: 3 });
    ctx.fillStyle = ink;
    ctx.font = `700 34px ${FONT}`;
    wrapText(ctx, value, tx, y + 124, tw - 48, 44, 1);
  });
  y += 172;

  // crop to content, then footer
  const H = Math.round(y + 150);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d");
  octx.drawImage(canvas, 0, 0);
  octx.fillStyle = paper;
  octx.fillRect(0, y, W, H - y);
  return finishPoster(out, octx, W, H, X, { ink, ink2, rule, accent });
}

function finishPoster(canvas, ctx, W, H, X, { ink, ink2, rule, accent }) {
  ctx.fillStyle = rule;
  ctx.fillRect(X, H - 132, W - X * 2, 2);
  drawText(ctx, `你也来测测 → ${location.host}`, X, H - 66, { font: `500 26px ${FONT}`, color: ink2 });
  drawText(ctx, "Chiikawa 性格测试", W - X, H - 66, { font: `700 26px ${FONT}`, color: ink, align: "right" });
  ctx.font = `700 26px ${FONT}`;
  const tw = ctx.measureText("Chiikawa 性格测试").width;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(W - X - tw - 22, H - 75, 7, 0, Math.PI * 2);
  ctx.fill();

  return new Promise((resolve, reject) => {
    canvas.toBlob(b => b ? resolve(b) : reject(new Error("canvas toBlob failed")), "image/png");
  });
}

function sectionLabel(ctx, text, x, y, color, rule, width) {
  drawText(ctx, text, x, y + 28, { font: `650 25px ${FONT}`, color, spacing: 3 });
  ctx.fillStyle = rule;
  ctx.font = `650 25px ${FONT}`;
  const lw = ctx.measureText(text).width + text.length * 3 + 24;
  ctx.fillRect(x + lw, y + 19, width - lw, 2);
  return y + 64;
}

function drawText(ctx, text, x, y, { font, color, align = "start", spacing = 0 }) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  const tracked = spacing && "letterSpacing" in ctx;
  if (tracked) ctx.letterSpacing = `${spacing}px`;
  // Trailing tracking would push centred/right text off its anchor.
  const shift = tracked ? (align === "center" ? spacing / 2 : align === "right" ? spacing : 0) : 0;
  ctx.fillText(text, x + shift, y);
  if (tracked) ctx.letterSpacing = "0px";
  ctx.textAlign = "start";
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 3, bank: questionBank, answers: state.answers, artSeed: quizArtSeed, artPlan: quizArtPlan,
      companion: selectedCompanion().value
    }));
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

// The companion choice outlives an attempt, including one replaced by ?quiz=new.
function restoreCompanionChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    const choice = companionChoices.find(input => input.value === saved?.companion);
    if (choice) choice.checked = true;
  } catch {}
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
      const choice = companionChoices.find(input => input.value === saved.companion);
      if (choice) choice.checked = true;
      if (Number.isInteger(saved.artSeed) && saved.artSeed >= 0 && saved.artSeed <= 0xffffffff) {
        quizArtSeed = saved.artSeed;
      }
      if (window.QuizArt) {
        quizArtPlan = window.QuizArt.restoreStickerPlan(saved.artPlan, totalQuestions, characters);
        // Attempts begun before stickers used the original role artwork sequence.
        if (!quizArtPlan && state.answers.length) ensureQuizArtPlan(window.QuizArt, true);
      }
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
  previousQuizArtFirst = quizArtPlan?.ids[0] || "";
  quizArtSeed = (quizArtSeed + 1 + Math.floor(Math.random() * 0xffffffff)) >>> 0;
  quizArtSequence = [];
  quizArtPlan = null;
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

  setScreenTint(screenResult, primary);
  resultCard.innerHTML = heroHtml(primary, { eyebrow: "好友分享的角色卡", name: primary.name, score: NaN, headingId: "resultName" });
  renderAxes(axes, `${primary.name} 的四维画像`, primary.mbti);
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

  // A shared card is not the current attempt. Only its non-destructive CTA is available.
  restartTop.hidden = true;
  showScreen(screenResult);
}

/* ===== go ===== */
init();

})();
