import assert from "node:assert/strict";
import test from "node:test";

import { categoryLayers, cleanLayers, countLayers, layersOf, offByLayers, offLayers } from "../scripts/layer-logic.mjs";

const layers = cleanLayers([
  {id: "orte", name: "Städte und Orte", categories: ["city", "village"]},
  {id: "reiche1023", name: "Reiche 1023", categories: [], on: false},
  {id: "reiche1034", name: "Reiche 1034", categories: []},
  {id: "gm", name: "Meisterwissen", categories: ["secret"], gm: true},
  {id: "", name: "no id"},
  {id: "orte", name: "duplicate"}
]);

test("cleanLayers keeps valid layers once", () => {
  assert.deepEqual(layers.map(l => l.id), ["orte", "reiche1023", "reiche1034", "gm"]);
  assert.equal(layers[1].on, false);
  assert.equal(layers[3].gm, true);
  assert.deepEqual(cleanLayers("nope"), []);
});

test("a pin belongs to its own layer or the layers of its category", () => {
  assert.deepEqual(layersOf({category: "city"}, layers), ["orte"]);
  assert.deepEqual(layersOf({category: "city", layer: "reiche1034"}, layers), ["reiche1034"]);
  assert.deepEqual(layersOf({layer: "unknown"}, layers), []);
  assert.deepEqual(layersOf({}, layers), []);
});

test("hidden only when all of its layers are off", () => {
  const off = new Set(["orte"]);
  assert.equal(offByLayers({category: "city"}, layers, off), true);
  assert.equal(offByLayers({category: "other"}, layers, off), false);
  assert.equal(offByLayers({layer: "reiche1034"}, layers, off), false);
  assert.equal(offByLayers({category: "city"}, [], off), false);
});

test("start state, own choice and GM layers", () => {
  assert.deepEqual([...offLayers(layers, undefined, true)], ["reiche1023"]);
  assert.deepEqual([...offLayers(layers, undefined, false)].sort(), ["gm", "reiche1023"]);
  assert.deepEqual([...offLayers(layers, ["orte", "gone"], true)], ["orte"]);
  assert.deepEqual([...offLayers(layers, [], false)], ["gm"]);
});

test("counts and category layers", () => {
  const counts = countLayers([{category: "city"}, {category: "village"}, {layer: "reiche1034"}, {}], layers);
  assert.equal(counts.get("orte"), 2);
  assert.equal(counts.get("reiche1034"), 1);
  assert.equal(counts.get("gm"), 0);
  const cats = [{id: "a", name: "A", icon: "", color: "#111111"}, {id: "b", name: "B", icon: "", color: "#222222"}];
  assert.deepEqual(categoryLayers(cats, new Set(["b"])).map(l => l.id), ["b"]);
});

test("pins only on GM layers are kept for the GM", async () => {
  const { gmOnly } = await import("../scripts/layer-logic.mjs");
  assert.equal(gmOnly({category: "secret"}, layers), true);
  assert.equal(gmOnly({category: "city"}, layers), false);
  assert.equal(gmOnly({category: "nothing"}, layers), false);
  assert.equal(gmOnly({layer: "gm"}, layers), true);
});

test("label point of an area", async () => {
  const { labelPoint } = await import("../scripts/area-logic.mjs");
  assert.deepEqual(labelPoint([10, 20], 100, 50), {x: 10, y: 20});
  assert.equal(labelPoint([110, 20], 100, 50), null);
  assert.equal(labelPoint(["a", 2], 100, 50), null);
  assert.equal(labelPoint(null, 100, 50), null);
});
