/* Independent from quiz scoring: the same attempt seed reproduces its art. */
(function (root, make) {
  const api = make();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.QuizArt = api;
})(typeof globalThis === "object" ? globalThis : this, () => {
  // These groups use the question IDs, so editing or moving a question won't change its setting.
  const sceneQuestions = {
    meadow: [5, 7, 10, 11, 17, 19, 22],
    night: [2, 14, 15, 16, 24],
    market: [1, 3, 8, 12, 13, 21, 23],
    morning: [4, 6, 9, 18, 20],
  };
  const sceneByQuestion = new Map(Object.entries(sceneQuestions).flatMap(([scene, ids]) =>
    ids.map(id => [id, scene])));
  const sourceByQuestion = new Map([
    [21, {label: "看看狮萨在动画里的初登场", url: "https://www.anime-chiikawa.jp/info.html?k=entry%2F231204"}],
    [22, {label: "认识原作里负责讨伐的角色", url: "https://www.chiikawaofficial.com/characters"}],
    [24, {label: "看看动画里的睡衣派对组", url: "https://www.anime-chiikawa.jp/info.html?k=entry%2F240223"}],
  ]);

  function getQuestionScene(id) {
    return { scene: sceneByQuestion.get(id) || "morning", source: sourceByQuestion.get(id) };
  }

  // Story checkpoints are presentation only: no saved bank, scores or results are changed.
  const islandChapters = Object.freeze([
    Object.freeze({key: "dock", name: "码头集合", prop: "film-chiikawa", line: "吉伊把棒棒糖带上了船，出发！"}),
    Object.freeze({key: "shore", name: "浅滩拾贝", prop: "wave", line: "浪花退去，露出一串贝壳。"}),
    Object.freeze({key: "reef", name: "珊瑚湾", prop: "film-hachiware", line: "小八指着前面：珊瑚后面还有一条路！"}),
    Object.freeze({key: "starlight", name: "星光返航", prop: "film-cave-boat", line: "小船穿过蓝洞，顺着星光往回划。"}),
  ]);

  function getIslandChapter(index, total) {
    const length = Math.max(1, Math.floor(total) || 1);
    const position = Math.min(length - 1, Math.max(0, Math.floor(index) || 0));
    return islandChapters[Math.floor(position * islandChapters.length / length)];
  }

  // One illustrated line per question ID, independent from the random sticker deck.
  // This is decorative dialogue, not part of the question bank or the saved score.
  const postcards = Object.freeze([
    [1, "吉伊", "这张请柬上，画了好大一只贝壳。"],
    [2, "小八", "枕头晒过太阳了，还有一点暖。"],
    [3, "兔兔", "呀哈！这只海螺能收到消息吗？"],
    [4, "古本", "地图好大，摊开能坐下四个人。"],
    [5, "吉伊", "远远那片叶子，好像也在招手。"],
    [6, "栗子馒头", "清单还是空白的。先放颗石头压住。"],
    [7, "飞鼠", "等等，我把海螺换到这边耳朵。"],
    [8, "狮萨", "小篮子提好了。咦，门口有铃铛！"],
    [9, "小八", "铅笔削好了，拿倒也没关系吧？"],
    [10, "兔兔", "乌拉……车窗上的云，开得比我们快。"],
    [11, "古本", "杯子放这儿。你慢慢说，我听着。"],
    [12, "海獭", "先把桨收起来，听听两边的浪。"],
    [13, "飞鼠", "这枚贝壳是我画的！你看这个颜色。"],
    [14, "栗子馒头", "牛奶还没喝完呢，让我想一想。"],
    [15, "兔兔", "呀哈？两个贝壳都在发光！"],
    [16, "狮萨", "这粒沙卡住了，后面的还在排队。"],
    [17, "小八", "刚好带了雨衣。你听，雨点在敲帽子。"],
    [18, "吉伊", "蓝盒子打开了。原来贝壳都在里面。"],
    [19, "古本", "行李箱里留了个空格，装路上捡到的。"],
    [20, "海獭", "风有点急，等指针停稳再看。"],
    [21, "狮萨", "第一颗饭团捏好了，好像有点太大。"],
    [22, "海獭", "脚印比小旗还大。大家看见了吗？"],
    [23, "飞鼠", "等一下！相机里的上一张是什么？"],
    [24, "吉伊", "灯关了，枕头边还留了一颗星。"],
  ].map(([id, speaker, line]) => Object.freeze({
    id, speaker, line, image: `images/quiz-dialogue-v2/q${String(id).padStart(2, "0")}.webp`,
  })));
  const postcardById = new Map(postcards.map(card => [card.id, card]));
  const getQuestionPostcard = id => postcardById.get(id);

  const MAX_STICKERS = 96;
  const ART_PLAN_VERSION = 1;
  const stickerPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const rolePattern = /^[A-Z0-9]{4}$/;

  function stickerPath(id) {
    return typeof id === "string" && id.length <= 56 && stickerPattern.test(id)
      ? `images/quiz-stickers/${id}.webp` : "";
  }

  const removedStickerArtwork = Object.freeze({"firelight-islander": "native-leaves-movie", "fruit-blueberry": "native-siren-movie", "fruit-peach": "native-mermaid-movie", "fruit-banana": "native-shimi-movie", "pan-green-cap": "native-poch-anime", "pan-winged-usagi": "native-labor-anime", "pan-pink-nightcap": "native-ramen-anime"});
  const displayStickerPath = id => stickerPath(Object.prototype.hasOwnProperty.call(removedStickerArtwork, id) ? removedStickerArtwork[id] : id);

  function normalizeStickerManifest(manifest) {
    if (manifest?.version !== ART_PLAN_VERSION || !Array.isArray(manifest.stickers) ||
        manifest.stickers.length > MAX_STICKERS) return [];
    const ids = new Set();
    const out = [];
    for (const entry of manifest.stickers) {
      const image = stickerPath(entry?.id);
      if (!image || image !== entry.image || ids.has(entry.id)) continue;
      ids.add(entry.id);
      out.push({id: entry.id, image});
    }
    return out;
  }

  function seededRandom(seed) {
    let rng = seed >>> 0;
    return () => {
      rng = (rng + 0x6d2b79f5) >>> 0;
      let value = Math.imul(rng ^ (rng >>> 15), rng | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(deck, random) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function createArtSequence(characters, count, seed) {
    const seen = new Set();
    const source = characters.filter(character => {
      if (!character.image || seen.has(character.image)) return false;
      seen.add(character.image);
      return true;
    });
    if (!source.length) return [];
    const random = seededRandom(seed);
    const sequence = [];
    while (sequence.length < count) {
      const deck = shuffle(source.slice(), random);
      if (deck.length > 1 && sequence[sequence.length - 1] === deck[0]) {
        const i = 1 + Math.floor(random() * (deck.length - 1));
        [deck[i], deck[0]] = [deck[0], deck[i]];
      }
      sequence.push(...deck);
    }
    return sequence.slice(0, count);
  }

  function createStickerPlan(stickers, roleSequence, count, seed, previousFirst = "") {
    const random = seededRandom(seed ^ 0x4b7a70be);
    const curated = shuffle(stickers.map(slot => "s:" + slot.id), random).slice(0, count);
    const roleSlots = roleSequence.slice(0, count - curated.length).map(role => "r:" + role.code);
    const ids = curated.length ? shuffle(curated.concat(roleSlots), random) : roleSlots;
    if (ids.length > 1 && ids[0] === previousFirst) {
      const next = ids.findIndex(id => id !== previousFirst);
      if (next > 0) [ids[0], ids[next]] = [ids[next], ids[0]];
    }
    return {version: ART_PLAN_VERSION, ids};
  }

  function restoreStickerPlan(value, count, characters) {
    if (value?.version !== ART_PLAN_VERSION || !Array.isArray(value.ids) || value.ids.length !== count) return null;
    const roles = new Set(characters.map(c => c.code));
    const stickers = new Set();
    for (const id of value.ids) {
      if (typeof id !== "string") return null;
      const key = id.slice(2);
      if (id.startsWith("r:") && rolePattern.test(key) && roles.has(key)) continue;
      if (!id.startsWith("s:") || !stickerPath(key) || stickers.has(key)) return null;
      stickers.add(key);
    }
    return {version: ART_PLAN_VERSION, ids: value.ids.slice()};
  }

  return {postcards, getQuestionPostcard, createArtSequence, getQuestionScene, getIslandChapter, stickerPath, displayStickerPath, removedStickerArtwork, normalizeStickerManifest, createStickerPlan, restoreStickerPlan, MAX_STICKERS};
});
