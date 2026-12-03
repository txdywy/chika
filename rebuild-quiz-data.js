#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const QUESTIONS_PATH = path.join(ROOT, 'quiz-questions.json');
const CHARACTERS_PATH = path.join(ROOT, 'quiz-characters.json');

const AXES = ['ei', 'sn', 'tf', 'jp'];
const STYLES = ['warmth', 'weirdness', 'showmanship', 'discipline', 'edge', 'softness'];

const questions = [
  // ===== E / I =====
  { id: 1, axis: 'ei', scene: '🎪 小聚会', title: '第一次去一个谁都不熟的小聚会，你通常会？', answers: [
    { text: '主动找人搭话，十分钟内认识半个场子。', scores: { ei: 2, showmanship: 1 } },
    { text: '先跟主办方打个招呼，弄清楚流程再融入。', scores: { ei: 1, discipline: 1 } },
    { text: '跟着认识的人走，听大家聊，偶尔接一句。', scores: { ei: -1, softness: 1 } },
    { text: '找个角落观察全场，心里给每个人起外号。', scores: { ei: -2, weirdness: 1 } }
  ] },
  { id: 2, axis: 'ei', scene: '🔋 充电', title: '忙完一整周，周五晚上你最想怎么充电？', answers: [
    { text: '临时拉一群人去个从没去过的地方。', scores: { ei: 2, weirdness: 1 } },
    { text: '叫一两个好朋友出来，边走边聊。', scores: { ei: 1, warmth: 1 } },
    { text: '回家把清单上的小事做完，再舒服地躺下。', scores: { ei: -1, discipline: 1 } },
    { text: '关掉通知，谁也别找我，电量回满再说。', scores: { ei: -2, softness: 1 } }
  ] },
  { id: 3, axis: 'ei', scene: '💬 群聊', title: '群里有人问了个问题，半天没人回，你会？', answers: [
    { text: '直接 @ 几个人：“你们怎么看？”不让它冷着。', scores: { ei: 2, edge: 1 } },
    { text: '先发个表情接住，再慢慢补一句。', scores: { ei: 1, warmth: 1 } },
    { text: '先查清楚再回，不想说错。', scores: { ei: -1, discipline: 1 } },
    { text: '在心里回了八百字，最后一个字也没发。', scores: { ei: -2, softness: 1 } }
  ] },
  { id: 4, axis: 'ei', scene: '🧩 分工', title: '小组任务分工时，你最想拿哪一块？', answers: [
    { text: '对外汇报交给我，上台我不怕。', scores: { ei: 2, showmanship: 1 } },
    { text: '我来拉群、对进度、催大家。', scores: { ei: 1, discipline: 1 } },
    { text: '我做幕后，顺手帮卡住的人。', scores: { ei: -1, warmth: 1 } },
    { text: '给我一块独立的活，少开会就行。', scores: { ei: -2, edge: 1 } }
  ] },
  { id: 5, axis: 'ei', scene: '🚶 路上', title: '路上远远看到一个半熟的人，你会？', answers: [
    { text: '隔老远就挥手喊名字。', scores: { ei: 2, showmanship: 1 } },
    { text: '走过去直接问：“最近在忙啥？”', scores: { ei: 1, edge: 1 } },
    { text: '点头微笑，脚步不停。', scores: { ei: -1, discipline: 1 } },
    { text: '假装看手机，祈祷对方没看见我。', scores: { ei: -2, softness: 1 } }
  ] },

  // ===== N / S =====
  { id: 6, axis: 'sn', scene: '📋 新任务', title: '接到一个全新的任务，你脑子里最先冒出来的是？', answers: [
    { text: '它最后能变成什么样？脑内已经出了三个版本。', scores: { sn: 2, weirdness: 1 } },
    { text: '做出来要怎么让大家眼前一亮。', scores: { sn: 1, showmanship: 1 } },
    { text: '有没有现成的模板和规则可以参考。', scores: { sn: -1, discipline: 1 } },
    { text: '先问清楚：交什么、什么时候交、谁说了算。', scores: { sn: -2, edge: 1 } }
  ] },
  { id: 7, axis: 'sn', scene: '🗣️ 听故事', title: '朋友跟你讲一段经历，你更容易被什么抓住？', answers: [
    { text: '这件事对 ta 来说意味着什么。', scores: { sn: 2, softness: 1 } },
    { text: '它让我联想到另一件八竿子打不着的事。', scores: { sn: 1, weirdness: 1 } },
    { text: '具体经过：然后呢？对方原话怎么说的？', scores: { sn: -1, warmth: 1 } },
    { text: '时间、地点、谁做了什么，顺序要对得上。', scores: { sn: -2, discipline: 1 } }
  ] },
  { id: 8, axis: 'sn', scene: '🛍️ 小店', title: '逛一家有点特别的小店，你最先注意到什么？', answers: [
    { text: '整体的概念和氛围，像走进一个故事。', scores: { sn: 2, weirdness: 1 } },
    { text: '某个让我想起一段回忆的小物件。', scores: { sn: 1, softness: 1 } },
    { text: '价格、材质、实不实用。', scores: { sn: -1, edge: 1 } },
    { text: '陈列、动线和做工这些具体细节。', scores: { sn: -2, discipline: 1 } }
  ] },
  { id: 9, axis: 'sn', scene: '🎯 学技能', title: '开始学一个新技能，你更喜欢怎么入门？', answers: [
    { text: '先搞懂底层原理，不懂原理不想动手。', scores: { sn: 2, edge: 1 } },
    { text: '先看高手能玩出什么花样，给自己一个目标。', scores: { sn: 1, showmanship: 1 } },
    { text: '找个会的人带一带，跟着做。', scores: { sn: -1, warmth: 1 } },
    { text: '照着教程一步步来，先把基本功练稳。', scores: { sn: -2, discipline: 1 } }
  ] },
  { id: 10, axis: 'sn', scene: '🚌 发呆', title: '坐车发呆的时候，你脑子里通常在？', answers: [
    { text: '构思一个平行世界的剧情。', scores: { sn: 2, weirdness: 1 } },
    { text: '回放今天某个小瞬间的感受。', scores: { sn: 1, softness: 1 } },
    { text: '过一遍明天要做的事。', scores: { sn: -1, discipline: 1 } },
    { text: '看窗外：哪家店新开了，谁的包挺好看。', scores: { sn: -2, warmth: 1 } }
  ] },

  // ===== T / F =====
  { id: 11, axis: 'tf', scene: '🫂 倾诉', title: '朋友半夜来找你倾诉，你的第一反应是？', answers: [
    { text: '先接住情绪：“我在，你慢慢说。”', scores: { tf: -2, warmth: 1 } },
    { text: '陪 ta 一起骂，骂得比 ta 还起劲。', scores: { tf: -1, edge: 1 } },
    { text: '帮 ta 把问题拆开，一条条看。', scores: { tf: 1, discipline: 1 } },
    { text: '直接说我的判断，哪怕不太好听。', scores: { tf: 2, edge: 1 } }
  ] },
  { id: 12, axis: 'tf', scene: '⚖️ 分歧', title: '团队意见僵住了，你更想怎么推进？', answers: [
    { text: '先别伤和气，关系坏了事情更难做。', scores: { tf: -2, warmth: 1 } },
    { text: '提一个两边都没想到的折中怪招。', scores: { tf: -1, weirdness: 1 } },
    { text: '把标准写下来，按标准来定。', scores: { tf: 1, discipline: 1 } },
    { text: '把分歧摆上台面，逐条辩到清楚为止。', scores: { tf: 2, showmanship: 1 } }
  ] },
  { id: 13, axis: 'tf', scene: '🎨 作品', title: '朋友把刚做完的作品发给你看，你会？', answers: [
    { text: '先认真夸，把每个闪光点都找出来。', scores: { tf: -2, softness: 1 } },
    { text: '先问 ta 自己最满意哪里。', scores: { tf: -1, warmth: 1 } },
    { text: '提一个 ta 没想到的新角度。', scores: { tf: 1, weirdness: 1 } },
    { text: '直接指出最影响效果的那一处。', scores: { tf: 2, edge: 1 } }
  ] },
  { id: 14, axis: 'tf', scene: '🙅 拒绝', title: '有人请你帮一个你其实不太想帮的忙，你会？', answers: [
    { text: '很难开口，最后多半还是答应了。', scores: { tf: -2, softness: 1 } },
    { text: '讲清自己的难处，再推荐别的办法。', scores: { tf: -1, warmth: 1 } },
    { text: '说明边界和原因，干脆利落。', scores: { tf: 1, discipline: 1 } },
    { text: '不行就是不行，含糊反而更麻烦。', scores: { tf: 2, edge: 1 } }
  ] },
  { id: 15, axis: 'tf', scene: '🔀 二选一', title: '两个选择各有道理，你最后靠什么拍板？', answers: [
    { text: '哪个让我心里更踏实、更开心。', scores: { tf: -2, softness: 1 } },
    { text: '哪个故事更有意思，以后讲起来更好玩。', scores: { tf: -1, weirdness: 1 } },
    { text: '先想最坏情况，能接受就上。', scores: { tf: 1, edge: 1 } },
    { text: '列表打分，算清成本和回报。', scores: { tf: 2, discipline: 1 } }
  ] },

  // ===== J / P =====
  { id: 16, axis: 'jp', scene: '⏰ 截止日', title: '离截止还有一周，你更像哪一种？', answers: [
    { text: '当天就拆好计划，每天推进一点。', scores: { jp: 2, discipline: 1 } },
    { text: '先做完大半，留时间给队友兜底。', scores: { jp: 1, warmth: 1 } },
    { text: '放在心里酝酿，状态来了一口气做。', scores: { jp: -1, softness: 1 } },
    { text: '压线才是第一生产力，还能交得很精彩。', scores: { jp: -2, showmanship: 1 } }
  ] },
  { id: 17, axis: 'jp', scene: '🌧️ 计划有变', title: '安排好的行程突然被打乱，你会？', answers: [
    { text: '立刻重排，顺便问清楚是谁打乱的。', scores: { jp: 2, edge: 1 } },
    { text: '先确认还有哪些必须做，再调整。', scores: { jp: 1, discipline: 1 } },
    { text: '顺着走，说不定新路线更好玩。', scores: { jp: -1, weirdness: 1 } },
    { text: '那就不安排了，今天随缘。', scores: { jp: -2, softness: 1 } }
  ] },
  { id: 18, axis: 'jp', scene: '🗂️ 桌面', title: '你的书桌 / 工位通常是什么状态？', answers: [
    { text: '每样东西都有固定位置，闭眼也能拿到。', scores: { jp: 2, discipline: 1 } },
    { text: '整体整齐，但留着几样让我安心的小摆件。', scores: { jp: 1, softness: 1 } },
    { text: '看着乱，但我知道每样东西在哪。', scores: { jp: -1, weirdness: 1 } },
    { text: '整理？东西能用就行。', scores: { jp: -2, edge: 1 } }
  ] },
  { id: 19, axis: 'jp', scene: '🧳 旅行', title: '和朋友一起去旅行，你通常负责？', answers: [
    { text: '做一份精美攻略，顺手发给全队。', scores: { jp: 2, showmanship: 1 } },
    { text: '订好交通住宿，剩下边走边照顾大家。', scores: { jp: 1, warmth: 1 } },
    { text: '只定目的地，到了看心情。', scores: { jp: -1, softness: 1 } },
    { text: '买张最近出发的票，说走就走。', scores: { jp: -2, weirdness: 1 } }
  ] },
  { id: 20, axis: 'jp', scene: '⚡ 现在就定', title: '别人催你“现在就决定吧”，你会？', answers: [
    { text: '该拍板就拍板，拖着更难受。', scores: { jp: 2, edge: 1 } },
    { text: '快速收一下信息，然后给结论。', scores: { jp: 1, discipline: 1 } },
    { text: '先问问大家的想法，不急着定。', scores: { jp: -1, warmth: 1 } },
    { text: '能不能再多给我一个选项？', scores: { jp: -2, weirdness: 1 } }
  ] },

  // ===== 角色风格题（不计四维，只区分同类型角色） =====
  { id: 21, axis: 'style', scene: '🍙 开小摊', title: '如果在 Chiikawa 的世界里开一家小摊，你会开？', answers: [
    { text: '暖呼呼的饭团摊，记得每个熟客的口味。', scores: { warmth: 2, softness: 1 } },
    { text: '只卖一种怪味饮料，配方绝对保密。', scores: { weirdness: 2, edge: 1 } },
    { text: '边做边表演，排队的人比吃的人还开心。', scores: { showmanship: 2, warmth: 1 } },
    { text: '菜单固定、出餐飞快，从来不出错。', scores: { discipline: 2 } }
  ] },
  { id: 22, axis: 'style', scene: '⚔️ 讨伐', title: '讨伐任务里遇到一只比想象中大很多的怪，你会？', answers: [
    { text: '冲在最前面，先砍再说。', scores: { edge: 2, showmanship: 1 } },
    { text: '先把队友护到身后。', scores: { warmth: 2, discipline: 1 } },
    { text: '掏出一个谁都没见过的奇怪道具。', scores: { weirdness: 2, showmanship: 1 } },
    { text: '腿在发抖，但还是握紧武器没有跑。', scores: { softness: 2, discipline: 1 } }
  ] },
  { id: 23, axis: 'style', scene: '📸 丑照', title: '朋友把你的一张丑照发到了群里，你会？', answers: [
    { text: '发一张 ta 更丑的回敬，场面越乱越好。', scores: { showmanship: 2, weirdness: 1 } },
    { text: '认真回：“哪里丑了？删掉！”', scores: { edge: 2 } },
    { text: '默默难过一下，然后回个“哈哈”。', scores: { softness: 2, warmth: 1 } },
    { text: '笑着收藏，顺便提醒大家发照片前先问一声。', scores: { discipline: 2, warmth: 1 } }
  ] },
  { id: 24, axis: 'style', scene: '🌙 睡前', title: '睡前最后十分钟，你最可能在？', answers: [
    { text: '复盘今天，顺手写好明天的清单。', scores: { discipline: 2 } },
    { text: '给重要的人发一句晚安。', scores: { warmth: 2, softness: 1 } },
    { text: '刷到奇怪的冷知识，越看越精神。', scores: { weirdness: 2 } },
    { text: '在脑内重新吵一遍白天没吵赢的架。', scores: { edge: 2, softness: 1 } }
  ] }
];

// Present options in a fixed but mixed order: a Latin square over the four
// authored positions, so each pole appears in each slot equally often.
const ANSWER_ORDERS = [[2, 0, 3, 1], [1, 3, 0, 2], [3, 2, 1, 0], [0, 1, 2, 3], [2, 3, 0, 1], [3, 0, 1, 2], [1, 2, 3, 0], [0, 3, 2, 1]];

function shuffledAnswers(question, index) {
  const order = ANSWER_ORDERS[index % ANSWER_ORDERS.length];
  return { ...question, answers: order.map(i => question.answers[i]) };
}

const styleProfiles = {
  CHII: { warmth: 0.78, weirdness: 0.12, showmanship: 0.08, discipline: 0.42, edge: 0.08, softness: 0.98 },
  HACH: { warmth: 0.96, weirdness: 0.18, showmanship: 0.52, discipline: 0.62, edge: 0.10, softness: 0.58 },
  USAG: { warmth: 0.16, weirdness: 1.00, showmanship: 0.92, discipline: 0.08, edge: 0.28, softness: 0.04 },
  MOMO: { warmth: 0.28, weirdness: 0.42, showmanship: 0.98, discipline: 0.22, edge: 0.54, softness: 0.18 },
  KURI: { warmth: 0.34, weirdness: 0.22, showmanship: 0.06, discipline: 0.48, edge: 0.28, softness: 0.16 },
  RAKK: { warmth: 0.90, weirdness: 0.20, showmanship: 0.94, discipline: 0.24, edge: 0.18, softness: 0.18 },
  SHIS: { warmth: 0.98, weirdness: 0.10, showmanship: 0.10, discipline: 0.72, edge: 0.08, softness: 0.62 },
  FURU: { warmth: 0.58, weirdness: 0.58, showmanship: 0.04, discipline: 0.54, edge: 0.14, softness: 0.82 },
  LABO: { warmth: 0.26, weirdness: 0.06, showmanship: 0.06, discipline: 0.98, edge: 0.42, softness: 0.10 },
  POCH: { warmth: 0.56, weirdness: 0.30, showmanship: 0.10, discipline: 0.62, edge: 0.12, softness: 0.42 },
  RAMN: { warmth: 0.52, weirdness: 0.08, showmanship: 0.28, discipline: 0.94, edge: 0.56, softness: 0.10 },
  YATA: { warmth: 0.82, weirdness: 0.10, showmanship: 0.62, discipline: 0.48, edge: 0.12, softness: 0.26 },
  ANOK: { warmth: 0.08, weirdness: 0.94, showmanship: 0.86, discipline: 0.06, edge: 0.82, softness: 0.04 },
  DEKA: { warmth: 0.22, weirdness: 0.18, showmanship: 0.16, discipline: 0.94, edge: 0.62, softness: 0.08 },
  ODEE: { warmth: 0.48, weirdness: 0.82, showmanship: 0.30, discipline: 0.12, edge: 0.52, softness: 0.16 },
  GOBL: { warmth: 0.02, weirdness: 0.34, showmanship: 0.58, discipline: 0.04, edge: 0.98, softness: 0.02 },
  BLAC: { warmth: 0.04, weirdness: 0.88, showmanship: 0.02, discipline: 0.10, edge: 1.00, softness: 0.02 },
  SHOO: { warmth: 0.18, weirdness: 0.12, showmanship: 0.62, discipline: 0.86, edge: 0.64, softness: 0.06 },
  MAJO: { warmth: 0.08, weirdness: 0.92, showmanship: 0.08, discipline: 0.82, edge: 0.82, softness: 0.06 },
  KABU: { warmth: 0.24, weirdness: 0.76, showmanship: 0.24, discipline: 0.16, edge: 0.24, softness: 0.72 },
  MUCH: { warmth: 0.62, weirdness: 0.16, showmanship: 0.96, discipline: 0.74, edge: 0.24, softness: 0.18 },
  PAJA: { warmth: 0.74, weirdness: 0.66, showmanship: 0.62, discipline: 0.12, edge: 0.04, softness: 0.52 }
};

const profileOverrides = {
  CHII: { ei: -0.92, sn: 0.18, tf: -0.88, jp: -0.12 },
  HACH: { ei: 0.86, sn: -0.22, tf: -0.92, jp: 0.58 },
  USAG: { ei: 0.92, sn: 0.96, tf: 0.22, jp: -0.96 },
  MOMO: { ei: 0.92, sn: -0.66, tf: 0.48, jp: -0.52 },
  KURI: { ei: -0.82, sn: -0.62, tf: 0.48, jp: -0.58 },
  RAKK: { ei: 0.94, sn: 0.72, tf: -0.62, jp: -0.56 },
  SHIS: { ei: -0.72, sn: -0.62, tf: -0.92, jp: 0.64 },
  FURU: { ei: -0.92, sn: 0.86, tf: -0.72, jp: 0.52 },
  LABO: { ei: -0.38, sn: -0.78, tf: 0.72, jp: 0.96 },
  POCH: { ei: -0.72, sn: -0.48, tf: -0.46, jp: -0.34 },
  RAMN: { ei: 0.64, sn: -0.72, tf: 0.88, jp: 0.92 },
  YATA: { ei: 0.88, sn: -0.52, tf: -0.26, jp: -0.32 },
  ANOK: { ei: 0.76, sn: -0.18, tf: -0.18, jp: -0.84 },
  DEKA: { ei: -0.54, sn: 0.34, tf: 0.92, jp: 0.86 },
  ODEE: { ei: 0.48, sn: 0.82, tf: 0.12, jp: -0.70 },
  GOBL: { ei: 0.72, sn: 0.62, tf: 0.42, jp: -0.84 },
  BLAC: { ei: -0.92, sn: 0.92, tf: 0.24, jp: -0.24 },
  SHOO: { ei: 0.82, sn: 0.58, tf: 0.88, jp: 0.84 },
  MAJO: { ei: -0.76, sn: 0.96, tf: 0.74, jp: 0.66 },
  KABU: { ei: -0.62, sn: 0.36, tf: 0.12, jp: -0.46 },
  MUCH: { ei: 0.92, sn: 0.44, tf: -0.54, jp: 0.72 },
  PAJA: { ei: 0.88, sn: 0.62, tf: -0.42, jp: -0.82 }
};

function deriveProfile(mbti, code) {
  const base = {
    ei: mbti[0] === 'E' ? 0.8 : -0.8,
    sn: mbti[1] === 'N' ? 0.8 : -0.8,
    tf: mbti[2] === 'T' ? 0.8 : -0.8,
    jp: mbti[3] === 'J' ? 0.8 : -0.8
  };
  return { ...base, ...(profileOverrides[code] || {}) };
}

function roundObject(obj) {
  return Object.fromEntries(
    Object.entries(obj).map(([key, value]) => [key, Number(value.toFixed(2))])
  );
}

function rebuildQuestions() {
  const payload = {
    meta: {
      version: '4.0',
      total_questions: questions.length,
      description: 'Chiikawa MBTI 娱乐向测试：每条 MBTI 维度 5 题（强弱两档、两极各两项、选项乱序），另有 4 道只计角色风格的情境题。',
      axes_legend: {
        ei: '外向(E) <-> 内向(I)',
        sn: '直觉(N) <-> 实感(S)',
        tf: '思考(T) <-> 情感(F)',
        jp: '判断(J) <-> 知觉(P)'
      },
      styles_legend: {
        warmth: '照顾与接住他人的倾向',
        weirdness: '跳脱、脑洞和反常规风格',
        showmanship: '被看见、带气氛和舞台感',
        discipline: '秩序、收束和执行感',
        edge: '锋利、直给和攻击性',
        softness: '脆弱、敏感和低刺激偏好'
      }
    },
    questions: questions.map(shuffledAnswers)
  };

  fs.writeFileSync(QUESTIONS_PATH, JSON.stringify(payload, null, 2) + '\n');
}

function rebuildCharacters() {
  const source = JSON.parse(fs.readFileSync(CHARACTERS_PATH, 'utf8'));
  const rebuilt = source.characters.map((character) => {
    const { traits, focusTraits, ...rest } = character;
    return {
    ...rest,
    typeCode: character.sbtI,
    profile: roundObject(deriveProfile(character.mbti, character.code)),
    styleProfile: roundObject(styleProfiles[character.code]),
    resultNotes: {
      mbtiArchetype:
        `${character.mbti} 原型会定义你的四维主轮廓，角色风格只负责微调同类型角色之间的差异。`,
      styleBias:
        `${character.name} 的角色风格重点在 ${Object.entries(styleProfiles[character.code]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([key]) => key).join(' / ')}。`
    }
    };
  });

  const { calibrate } = require('./quiz-sim');
  const calibration = calibrate(questions, rebuilt);
  rebuilt.forEach(character => { character.calibration = calibration[character.code]; });

  const payload = {
    sbt_legend: source.sbt_legend,
    meta: {
      version: '5.0',
      description: '22 个 Chiikawa 角色画像：MBTI 四维原型、6 个风格副维度和校准先验。',
      scoring_model: {
        method: '最近原型：四维平方距离 + 相对风格平方距离，加角色校准先验',
        primary_axes_weight: 1,
        style_weight: 2,
        calibration: '用固定种子模拟的宽泛人群，使各角色的命中概率接近均匀'
      }
    },
    axes_legend: {
      ei: '外向(E) <-> 内向(I)',
      sn: '直觉(N) <-> 实感(S)',
      tf: '思考(T) <-> 情感(F)',
      jp: '判断(J) <-> 知觉(P)'
    },
    styles_legend: {
      warmth: '照顾与接住他人的倾向',
      weirdness: '跳脱、脑洞和反常规风格',
      showmanship: '被看见、带气氛和舞台感',
      discipline: '秩序、收束和执行感',
      edge: '锋利、直给和攻击性',
      softness: '脆弱、敏感和低刺激偏好'
    },
    characters: rebuilt
  };

  fs.writeFileSync(CHARACTERS_PATH, JSON.stringify(payload, null, 2) + '\n');
}

if (require.main === module) {
  rebuildQuestions();
  rebuildCharacters();
}
