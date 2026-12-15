export function shuffle(array, rng = Math.random) {
  const copy = Array.from(array);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

export function shuffleOptions(optionsObj, correctKey, rng = Math.random) {
  const entries = OPTION_KEYS
    .filter((key) => optionsObj && Object.prototype.hasOwnProperty.call(optionsObj, key))
    .map((originalKey) => ({
      originalKey,
      text: optionsObj[originalKey],
    }));

  const mixed = shuffle(entries, rng);
  let nextCorrectKey = correctKey;

  const options = mixed.map((entry, idx) => {
    const key = OPTION_KEYS[idx] ?? String.fromCharCode(65 + idx);
    if (entry.originalKey === correctKey) {
      nextCorrectKey = key;
    }
    return {
      key,
      text: entry.text,
    };
  });

  return {
    options,
    correctKey: nextCorrectKey,
  };
}
