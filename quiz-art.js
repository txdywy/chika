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

  function createArtSequence(characters, count, seed) {
    const seen = new Set();
    const source = characters.filter(character => {
      if (!character.image || seen.has(character.image)) return false;
      seen.add(character.image);
      return true;
    });
    if (!source.length) return [];
    let rng = seed >>> 0;
    function random() {
      rng = (rng + 0x6d2b79f5) >>> 0;
      let value = Math.imul(rng ^ (rng >>> 15), rng | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }
    const sequence = [];
    while (sequence.length < count) {
      const deck = source.slice();
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      if (deck.length > 1 && sequence[sequence.length - 1] === deck[0]) {
        // Select a different first card without discarding or duplicating any.
        const i = 1 + Math.floor(random() * (deck.length - 1));
        [deck[0], deck[i]] = [deck[i], deck[0]];
      }
      sequence.push(...deck);
    }
    return sequence.slice(0, count);
  }
  return {createArtSequence, getQuestionScene, getIslandChapter};
});
