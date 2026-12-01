import test from "node:test";
import assert from "node:assert/strict";
import { createWeightedProgress } from "../web/src/game/loading-progress.js";

test("weighted loading progress combines measured stage completion", () => {
  const updates = [];
  const progress = createWeightedProgress(
    { prepare: 0.05, appearance: 0.42, area: 0.41, initialize: 0.12 },
    (value, label) => updates.push({ value, label })
  );
  assert.ok(Math.abs(progress.set("prepare", 1, "Player data ready") - 0.05) < 1e-9);
  assert.ok(Math.abs(progress.set("appearance", 0.5, "Loading model") - 0.26) < 1e-9);
  assert.ok(Math.abs(progress.set("area", 0.5, "Loading zone") - 0.465) < 1e-9);
  assert.equal(progress.value, updates.at(-1).value);
  assert.equal(updates.at(-1).label, "Loading zone");
});

test("weighted progress is monotonic and clamps stage values", () => {
  const values = [];
  const progress = createWeightedProgress({ model: 0.5, world: 0.5 }, value => values.push(value));
  progress.set("model", 0.8);
  progress.set("world", 0.4);
  progress.set("model", 0.2);
  progress.set("world", 3);
  assert.deepEqual(values.map(value => Number(value.toFixed(8))), [0.4, 0.6, 0.6, 0.9]);
  assert.equal(progress.value, 0.9);
  progress.finish();
  assert.equal(progress.value, 1);
  assert.equal(values.at(-1), 1);
});

test("weighted progress rejects invalid stages and empty weights", () => {
  assert.throws(() => createWeightedProgress({}), /positive stage weights/);
  const progress = createWeightedProgress({ model: 1 });
  assert.throws(() => progress.set("missing", 0.5), /Unknown loading stage/);
});
