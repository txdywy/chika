/* Independent from quiz scoring: the same attempt seed reproduces its art. */
(function (root, make) {
  const api = make();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.QuizArt = api;
})(typeof globalThis === "object" ? globalThis : this, () => {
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
  return {createArtSequence};
});
