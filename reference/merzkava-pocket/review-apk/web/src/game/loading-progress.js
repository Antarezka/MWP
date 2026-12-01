/**
 * Weighted progress aggregator for game-entry loading.
 * Each stage reports its own measured 0..1 completion; this module only
 * combines those measurements and never advances progress on a timer.
 */
export function createWeightedProgress(weights, onUpdate = () => {}) {
  const entries = Object.entries(weights || {}).filter(([, weight]) => Number(weight) > 0);
  const totalWeight = entries.reduce((sum, [, weight]) => sum + Number(weight), 0);
  if (!entries.length || totalWeight <= 0) throw new Error("Loading progress requires positive stage weights.");
  const values = new Map(entries.map(([key]) => [key, 0]));
  let lastValue = 0;

  function set(stage, value, label = "") {
    if (!values.has(stage)) throw new Error("Unknown loading stage: " + stage);
    const next = Math.max(0, Math.min(1, Number(value) || 0));
    values.set(stage, Math.max(values.get(stage), next));
    const measured = entries.reduce((sum, [key, weight]) => {
      return sum + (Number(weight) / totalWeight) * values.get(key);
    }, 0);
    lastValue = Math.max(lastValue, Math.min(1, measured));
    onUpdate(lastValue, String(label || stage));
    return lastValue;
  }

  return Object.freeze({
    set,
    finish(label = "Ready") {
      for (const [key] of entries) values.set(key, 1);
      lastValue = 1;
      onUpdate(1, String(label));
      return 1;
    },
    get value() { return lastValue; }
  });
}
