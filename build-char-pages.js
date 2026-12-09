#!/usr/bin/env node
/**
 * Generate 22 static character detail pages for SEO.
 * Each page is a self-contained HTML file with all character data
 * visible in the HTML (not JS-rendered) so search engines can index it.
 */

const fs = require('fs');
const path = require('path');
const { assignPolicy } = require('./scripts/site-policy');

const SITE_URL = 'https://chika.hackx64.eu.org';
const OUTPUT_ROOT = process.env.CHTI_OUTPUT_DIR || __dirname;
const CHAR_DIR = path.join(OUTPUT_ROOT, 'characters');
const SHARE_DIR = path.join(OUTPUT_ROOT, 'share');

// --- read data ---
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'quiz-characters.json'), 'utf-8'));
const characters = data.characters;

// --- helpers ---
function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

const IMAGE_MAP = require('./image-map.json');
const CUTOUTS = require('./image-cutouts.json');

function jsonLd(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

const codes = new Set();
for (const character of characters) {
  const { code, mbti } = character;
  if (!/^[A-Z]{4}$/.test(code) || codes.has(code)) throw new Error('Invalid or duplicate character code: ' + code);
  if (!/^[EI][SN][TF][JP]$/.test(mbti)) throw new Error('Invalid MBTI: ' + code);
  codes.add(code);
  const image = CUTOUTS[code] || IMAGE_MAP[code];
  if (typeof image !== 'string' || !image.startsWith('images/') ||
      image.split('/').some(part => !part || part === '.' || part === '..') ||
      !fs.statSync(path.join(__dirname, image), { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Character image missing or invalid: ' + code);
  }
}

function safeColor(c, fallback) {
  if (!c) return fallback;
  if (/^#[0-9A-Fa-f]{3,8}$/.test(c)) return c;
  if (/^[a-zA-Z]+$/.test(c)) return c;
  return fallback;
}

function imgPath(code) {
  return (CUTOUTS[code] || IMAGE_MAP[code]).split('/').map(encodeURIComponent).join('/');
}

function analytics(providers) {
  return '<script defer src="/analytics.js" data-providers="' + providers + '"></script>';
}

const BACK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>';

function topbar(right) {
  return `<nav class="topbar" aria-label="主导航">
      <a class="brand" href="/"><span class="brand-dot" aria-hidden="true"></span>CHTI</a>
      ${right}
    </nav>`;
}

function artHtml(c, size, eager = false) {
  // Small slots use the 192 px thumbnail from scripts/make-thumbs.py.
  const src = size <= 80 ? `images/thumbs/${c.code.toLowerCase()}-v1.webp` : imgPath(c.code);
  return `<span class="art" style="--size:${size}px;--tint:${safeColor(c.color, '#FFD0A0')}"><img src="/${src}" alt="${eager ? esc(c.name) : ''}" width="${size}" height="${size}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></span>`;
}

function tintStyle(c) {
  return `--tint:${safeColor(c.color, '#FFD0A0')}`;
}

function heroHtml(c, { eyebrow, pre = '', name }) {
  const typeCode = c.typeCode || c.sbtI;
  return `<div class="r-hero">
        <div class="r-hero-top">
          ${artHtml(c, 116, true)}
          <div class="r-hero-text">
            ${eyebrow ? `<p class="result-eyebrow">${esc(eyebrow)}</p>` : ''}
            <h1 class="result-name">${pre ? `<span class="result-pre">${esc(pre)} </span>` : ''}${esc(name)}</h1>
            <p class="result-title">${esc(c.title)}</p>
          </div>
        </div>
        <p class="result-oneliner">${esc(c.oneLiner)}</p>
        <div class="r-hero-foot">
          <p class="r-meta"><span class="code" title="人格编码">${esc(typeCode)}</span><span class="code" title="MBTI">${esc(c.mbti)}</span>${c.groupRole ? `<span>${esc(c.groupRole)}</span>` : ''}</p>
        </div>
      </div>`;
}

const AXIS_LABELS = { ei: [['E', '外向'], ['I', '内向']], sn: [['N', '直觉'], ['S', '实感']], tf: [['T', '思考'], ['F', '情感']], jp: [['J', '判断'], ['P', '知觉']] };

function axesHtml(c, title) {
  const p = c.profile;
  const axes = ['ei', 'sn', 'tf', 'jp'];
  if (!p || axes.some(axis => !Number.isFinite(p[axis]))) return '';
  const rows = axes.map(axis => {
    const v = Math.max(-1, Math.min(1, p[axis]));
    const [[pl, pn], [nl, nn]] = AXIS_LABELS[axis];
    const pct = Math.round(50 + Math.abs(v) * 50);
    const leftOn = v >= 0.02, rightOn = v <= -0.02;
    const mag = leftOn || rightOn ? Math.abs(v).toFixed(3) : '0';
    const lean = leftOn ? pn : rightOn ? nn : '均衡';
    return `
          <div class="axis" role="img" aria-label="${pn}与${nn}：偏${lean} ${leftOn || rightOn ? pct : 50}%">
            <div class="axis-labels" aria-hidden="true">
              <span class="axis-pole left${leftOn ? ' on' : ''}"><span class="code">${pl}</span>${pn}</span>
              ${leftOn || rightOn ? `<span class="axis-pct">${pct}<small>%</small></span>` : '<span class="axis-pct mid">均衡</span>'}
              <span class="axis-pole right${rightOn ? ' on' : ''}">${nn}<span class="code">${nl}</span></span>
            </div>
            <div class="axis-track" aria-hidden="true"><span class="axis-fill${v > 0 ? ' left' : ''}" style="--v:${mag}"></span><span class="axis-knob" style="--v:${mag};--d:${v > 0 ? -1 : 1}"></span></div>
          </div>`;
  }).join('');
  return `<section class="card sheet">
          <h2 class="card-label">${esc(title)}<span class="label-note code">${esc(c.mbti)}</span></h2>
          <div class="axes">${rows}
          </div>
        </section>`;
}

function charPage(c, idx) {
  const d = c.detail || {};
  const img = imgPath(c.code);
  const charUrl = `${SITE_URL}/characters/${c.code}/`;
  const shareImageUrl = `${SITE_URL}/social/${c.code}.jpg`;
  const typeCode = c.typeCode || c.sbtI;

  // SEO description: hand-crafted short summary, complete sentence, no truncation
  const shortDescriptions = {
    CHII: '吉伊卡哇（INFP / CRYF）：敏感胆小但善良努力，是最让人心疼的 Chiikawa 角色。查看完整性格分析、名场面和角色搭配。',
    HACH: '小八（ESFJ / HUGS）：外向热心善于表达，是 Chiikawa 世界里最会说人话的角色。查看完整性格分析、名场面和角色搭配。',
    USAG: '兔兔（ENTP / WILD）：疯狂自由不按套路出牌，是 Chiikawa 世界的混沌引擎。查看完整性格分析、名场面和角色搭配。',
    MOMO: '飞鼠（ESTP / GRAB）：自恋爱出风头但本质不坏的行动派。查看完整性格分析、名场面和角色搭配。',
    KURI: '栗子馒头（ISTP / LAZY）：佛系松弛有分寸的大人，最接近「活明白了」的角色。查看完整性格分析、名场面和角色搭配。',
    RAKK: '海獭（ENFP / HYPE）：活泼自信的社交恐怖分子，一出现就能热场的气氛担当。查看完整性格分析、名场面和角色搭配。',
    SHIS: '狮萨（ISFJ / WARM）：温柔细心默默付出，是不声不响但谁都离不开的存在。查看完整性格分析、名场面和角色搭配。',
    FURU: '古本（INFJ / DEEP）：安静深沉理想主义，内心有一个完整宇宙的神秘角色。查看完整性格分析、名场面和角色搭配。',
    LABO: '劳动铠甲人（ISTJ / PROC）：严谨务实守规矩的执行力担当，出了问题第一个被想到。查看完整性格分析、名场面和角色搭配。',
    POCH: '口袋铠甲人（ISFP / CHIL）：安静随性有品味，铠甲人世界里最有生活美学的角色。查看完整性格分析、名场面和角色搭配。',
    RAMN: '拉面铠甲人（ESTJ / BOSS）：管理型讲规则有底线，是铠甲人世界里开店的那一位。查看完整性格分析、名场面和角色搭配。',
    YATA: '摊贩铠甲人（ESFP / CASH）：接地气社交能力强，边忙边聊人情味拉满的烟火角色。查看完整性格分析、名场面和角色搭配。',
    ANOK: '那个孩子（ESFP / FAKE）：外表可爱但行为不可预测，看起来无害但实际很会整活。查看完整性格分析、名场面和角色搭配。',
    DEKA: '大强（INTJ / GIGA）：体型巨大实力强劲且有策略有想法的巨脑强者。查看完整性格分析、名场面和角色搭配。',
    ODEE: '欧德（ENFP / WACK）：大块头配怪脑回路，创意拉满逻辑随缘的搞笑角色。查看完整性格分析、名场面和角色搭配。',
    GOBL: '哥布林（ESTP / SCAM）：烦人捣蛋制造混乱，是会让血压升高的标准麻烦角色。查看完整性格分析、名场面和角色搭配。',
    BLAC: '黑星（INTP / WISH）：冷幽默荒诞大师，偏要往另一个方向实现的阴间角色。查看完整性格分析、名场面和角色搭配。',
    SHOO: '流星（ENTJ / LORD）：稀有发光体强势登场，平时看不到一出现就自带 BGM。查看完整性格分析、名场面和角色搭配。',
    MAJO: '山姥（INTJ / HEXA）：邪门冷静的偏门方案大师，你想不到的她都想到了。查看完整性格分析、名场面和角色搭配。',
    KABU: '吉伊卡菇（ISFP / FLIP）：吉伊卡哇加蘑菇的变异体，先萌后吓切面反转。查看完整性格分析、名场面和角色搭配。',
    MUCH: '营业超人（ENFJ / SHOW）：专业营业人格，表情管理和对外呈现永远满分。查看完整性格分析、名场面和角色搭配。',
    PAJA: '睡衣派对组（ENFP / PART）：团体型角色，一个人不行一群人很行的群嗨整活派。查看完整性格分析、名场面和角色搭配。'
  };
  const description = shortDescriptions[c.code] || `${c.name}：${c.sbtIFull}（${c.sbtI}）。${d.personality || ''}`;

  // Build name-to-code lookup for internal match links
  const nameToCode = Object.create(null);
  for (const ch of characters) { nameToCode[ch.name] = ch.code; }
  function matchLink(name) {
    const code = nameToCode[name];
    return code
      ? `<a href="/characters/${code}/">${esc(name)} →</a>`
      : esc(name);
  }

  const achievements = (d.achievements || []).map(a => `<li>${esc(a)}</li>`).join('\n        ');
  const evidence = (c.evidence || []).map(e => `<li>${esc(e)}</li>`).join('\n        ');

  // BreadcrumbList JSON-LD
  const breadcrumbJson = jsonLd({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "CHTI", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "角色列表", "item": `${SITE_URL}/characters/` },
      { "@type": "ListItem", "position": 3, "name": c.name, "item": charUrl }
    ]
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#FBF6F0" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#16120F" media="(prefers-color-scheme: dark)">
  <meta name="color-scheme" content="light dark">
  <title>${esc(c.name)} MBTI 是什么 | ${esc(c.name)}性格分析 | ${esc(typeCode)} ${esc(c.mbti)} | CHTI</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:title" content="${esc(c.name)} MBTI 是什么 | ${esc(c.name)}性格分析">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${shareImageUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(c.name)} 角色图">
  <meta property="og:url" content="${charUrl}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(c.name)} MBTI 是什么 | ${esc(c.name)}性格分析">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${shareImageUrl}">
  <link rel="canonical" href="${charUrl}">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🐹</text></svg>">
  <link rel="stylesheet" href="/styles.css">
  <meta name="robots" content="index, follow">

  <script type="application/ld+json">${jsonLd({
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": `${c.name} MBTI 是什么 | ${c.name}性格分析`,
    "description": description,
    "url": charUrl,
    "image": shareImageUrl,
    "mainEntity": {
      "@type": "Thing",
      "name": c.name,
      "description": d.personality || ''
    }
  })}</script>

  <script type="application/ld+json">${breadcrumbJson}</script>
  ${analytics('google,baidu')}
</head>
<body>
  <div class="shell">
    ${topbar('<a class="nav-link" href="/characters/">角色图鉴</a>')}
    <main class="screen active" style="${tintStyle(c)}">
      <div class="quiz-row">
        <a class="icon-btn" href="/characters/">${BACK_ICON}全部角色</a>
      </div>

      ${heroHtml(c, { eyebrow: '角色档案', name: c.name })}

      <article class="detail-list">
        ${axesHtml(c, c.name + ' 的四维画像')}

        <section class="card">
          <h2 class="card-label"><span class="code">${esc(c.sbtI)}</span><span>是什么 · ${esc(c.sbtIFull)}</span></h2>
          <p class="card-text">${esc(c.sbtIReason || '')}</p>
        </section>

        <section class="card">
          <h2 class="card-label">性格</h2>
          <p class="card-text">${esc(d.personality || '')}</p>
        </section>

        <section class="card">
          <h2 class="card-label">名场面</h2>
          <ol class="num-list">${achievements || '<li>暂无</li>'}
          </ol>
        </section>

        <section class="card">
          <h2 class="card-label">搞笑分析</h2>
          <p class="card-text">${esc(d.funnyAnalysis || '')}</p>
        </section>

        <div class="grid-2">
          <section class="card"><h2 class="card-label">喜欢</h2><p class="card-text">${esc(d.likes || '')}</p></section>
          <section class="card"><h2 class="card-label">讨厌</h2><p class="card-text">${esc(d.dislikes || '')}</p></section>
        </div>

        <div class="grid-2">
          <section class="card"><h2 class="card-label">压力反应</h2><p class="card-text">${esc(d.stressBehavior || '')}</p></section>
          <section class="card"><h2 class="card-label">电量</h2><p class="card-text">${esc(d.energyLevel || '')}</p></section>
        </div>

        <section class="card">
          <h2 class="card-label">口头禅</h2>
          <p class="quote">${esc(d.signature || '')}</p>
        </section>

        <div class="grid-2">
          <section class="card"><h2 class="card-label">最搭</h2><span class="match-name">${matchLink(c.bestMatch || '')}</span><p class="match-reason">${esc(c.bestMatchReason || '')}</p></section>
          <section class="card"><h2 class="card-label">最怕遇到</h2><span class="match-name">${matchLink(c.worstMatch || '')}</span><p class="match-reason">${esc(c.worstMatchReason || '')}</p></section>
        </div>

        <section class="card">
          <h2 class="card-label">为什么像</h2>
          <ol class="num-list">${evidence || '<li>暂无</li>'}
          </ol>
        </section>

        <section class="card">
          <h2 class="card-label">角色总结</h2>
          <p class="card-text">${esc(c.summary || '')}</p>
        </section>
      </article>

      <a class="btn btn-primary btn-block" href="/">测测你更像哪个角色</a>

      <nav class="pager" aria-label="角色导航">
        ${idx > 0
          ? `<a class="prev" href="/characters/${characters[idx - 1].code}/">← ${esc(characters[idx - 1].name)}</a>`
          : '<span></span>'}
        <a href="/characters/">角色列表</a>
        ${idx < characters.length - 1
          ? `<a class="next" href="/characters/${characters[idx + 1].code}/">${esc(characters[idx + 1].name)} →</a>`
          : '<span></span>'}
      </nav>

      <nav class="crumbs" aria-label="breadcrumb">
        <a href="/">CHTI</a><span>›</span><a href="/characters/">角色列表</a><span>›</span><span>${esc(c.name)}</span>
      </nav>
    </main>
  </div>
</body>
</html>`;
}

function sharePage(c) {
  const shareUrl = `${SITE_URL}/share/${c.code}/`;
  const shareImageUrl = `${SITE_URL}/social/${c.code}.jpg`;
  const description = `我测出来最像 ${c.name}。${c.oneLiner} 来测测你像哪个 Chiikawa 角色。`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#FBF6F0" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#16120F" media="(prefers-color-scheme: dark)">
  <meta name="color-scheme" content="light dark">
  <title>我测出来是 ${esc(c.name)} | CHTI</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:title" content="我测出来是 ${esc(c.name)} | CHTI">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${shareImageUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${esc(c.name)} 分享图">
  <meta property="og:url" content="${shareUrl}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="我测出来是 ${esc(c.name)} | CHTI">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${shareImageUrl}">
  <link rel="canonical" href="${shareUrl}">
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🐹</text></svg>">
  <link rel="stylesheet" href="/styles.css">

  <script type="application/ld+json">${jsonLd({
    "@context": "https://schema.org",
    "@type": "WebPage",
    "name": `我测出来是 ${c.name} | CHTI`,
    "description": description,
    "url": shareUrl,
    "image": shareImageUrl
  })}</script>
  ${analytics('google,baidu')}
</head>
<body>
  <div class="shell">
    ${topbar('<a class="nav-link" href="/characters/">角色图鉴</a>')}
    <main class="screen active" style="${tintStyle(c)}">
      ${heroHtml(c, { eyebrow: '好友的测试结果', pre: '我测出来是', name: c.name })}

      <section class="card">
        <h2 class="card-label">结果总结</h2>
        <p class="card-text">${esc(c.summary || '')}</p>
      </section>

      ${axesHtml(c, c.name + ' 的四维画像')}

      <div class="cta-row">
        <a class="btn btn-primary" href="/?quiz=try">我也测测</a>
        <a class="btn btn-soft" href="/characters/${c.code}/">查看角色详情</a>
      </div>
    </main>
  </div>
</body>
</html>`;
}

function indexPage() {
  const gridItems = characters.map(c => `
        <a class="roster-item" href="/characters/${c.code}/">
          ${artHtml(c, 56)}
          <span class="roster-name">${esc(c.name)}</span>
          <span class="roster-mbti">${esc(c.mbti)}</span>
        </a>`).join('');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#FBF6F0" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#16120F" media="(prefers-color-scheme: dark)">
  <meta name="color-scheme" content="light dark">
  <title>Chiikawa 角色大全 | 22个角色分析与MBTI | CHTI</title>
  <meta name="description" content="CHTI 收录 22 个 Chiikawa（吉伊卡哇）角色：${esc(characters.map(c => c.name).join('、'))}。查看每个角色的性格分析、MBTI、名场面和搭配建议。">
  <meta property="og:title" content="Chiikawa 角色大全 | 22个角色分析">
  <meta property="og:description" content="收录吉伊卡哇全部 22 个角色的性格分析和 MBTI 匹配。">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${SITE_URL}/og-cover.png">
  <meta property="og:url" content="${SITE_URL}/characters/">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Chiikawa 角色大全 | 22个角色分析">
  <meta name="twitter:description" content="收录吉伊卡哇全部 22 个角色的性格分析和 MBTI 匹配。">
  <meta name="twitter:image" content="${SITE_URL}/og-cover.png">
  <link rel="canonical" href="${SITE_URL}/characters/">
  <meta name="robots" content="index, follow">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🐹</text></svg>">
  <link rel="stylesheet" href="/styles.css">
  ${analytics('baidu')}

  <script type="application/ld+json">${jsonLd({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Chiikawa 角色大全",
    "description": "22个Chiikawa角色的性格分析和MBTI匹配",
    "url": `${SITE_URL}/characters/`,
    "numberOfItems": characters.length,
    "itemListElement": characters.map((c, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "name": c.name,
      "url": `${SITE_URL}/characters/${c.code}/`
    }))
  })}</script>
</head>
<body>
  <div class="shell">
    ${topbar('<a class="nav-link" href="/">开始测试</a>')}
    <main class="screen active">
      <header class="page-head">
        <p class="hero-kicker">Characters · ${characters.length}</p>
        <h1>Chiikawa 角色图鉴</h1>
        <p>收录 ${characters.length} 个 Chiikawa（吉伊卡哇）角色，点开看完整的性格分析、MBTI、名场面和搭配建议。</p>
      </header>

      <div class="roster-grid">
        ${gridItems}
      </div>

      <a class="btn btn-primary btn-block" href="/" style="margin-top:12px">测测你更像哪个角色</a>

      <section class="card" style="margin-top:12px">
        <h2 class="card-label">Chiikawa 角色简介</h2>
        <p class="card-text">Chiikawa（ちいかわ，吉伊卡哇）是日本漫画家ナガノ创作的漫画作品及其衍生动画的角色系列。CHTI 收录了包括主角团吉伊卡哇、小八、兔兔、飞鼠等在内的 ${characters.length} 个主要角色，每个角色都有独特的性格特征和 MBTI 类型。做一遍 CHTI 测试，就能看到自己在 MBTI 四维偏好和角色风格上最接近哪个角色。</p>
      </section>
    </main>
  </div>
</body>
</html>`;
}

// --- generate ---
if (fs.existsSync(CHAR_DIR)) {
  fs.rmSync(CHAR_DIR, { recursive: true });
}
fs.mkdirSync(CHAR_DIR, { recursive: true });

if (fs.existsSync(SHARE_DIR)) {
  fs.rmSync(SHARE_DIR, { recursive: true });
}
fs.mkdirSync(SHARE_DIR, { recursive: true });

for (let i = 0; i < characters.length; i++) {
  const c = characters[i];
  const dir = path.join(CHAR_DIR, c.code);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), assignPolicy(charPage(c, i)), 'utf-8');
  console.log(`  ✓ ${c.code} — ${c.name}`);

  const shareDir = path.join(SHARE_DIR, c.code);
  fs.mkdirSync(shareDir, { recursive: true });
  fs.writeFileSync(path.join(shareDir, 'index.html'), assignPolicy(sharePage(c)), 'utf-8');
  console.log(`  ✓ share/${c.code} — ${c.name}`);
}

fs.writeFileSync(path.join(CHAR_DIR, 'index.html'), assignPolicy(indexPage()), 'utf-8');
console.log('  ✓ index — 角色列表页');

// Do not use deployment time as last modification time.
const sitemapChars = characters.map(c =>
  `  <url>\n    <loc>${SITE_URL}/characters/${c.code}/</loc>\n    <priority>0.8</priority>\n  </url>`
).join('\n');

const sitemapContent = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${SITE_URL}/characters/</loc>
    <priority>0.9</priority>
  </url>
${sitemapChars}
</urlset>
`;

fs.writeFileSync(path.join(OUTPUT_ROOT, 'sitemap.xml'), sitemapContent, 'utf-8');
console.log('  ✓ sitemap.xml 已更新');

console.log(`\n✅ 已生成 22 个角色页 + 1 个列表页 + 22 个分享页，共 45 个文件`);
console.log(`   输出目录: ${CHAR_DIR}, ${SHARE_DIR}`);
