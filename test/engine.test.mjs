import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generatePersonas } from "../src/persona-engine.js";
import { runSimulation, evaluatePurchase } from "../src/scoring.js";
import { mulberry32, hashSeed, makeRandom } from "../src/rng.js";

const salon = JSON.parse(readFileSync(new URL("../scenarios/salon-owners.json", import.meta.url)));

test("generatePersonas is reproducible for the same seed", () => {
  const a = generatePersonas(salon.audience, { seed: "2701", count: 200 });
  const b = generatePersonas(salon.audience, { seed: "2701", count: 200 });
  assert.deepEqual(a, b);
});

test("different seeds give different populations", () => {
  const a = generatePersonas(salon.audience, { seed: "2701", count: 200 });
  const b = generatePersonas(salon.audience, { seed: "9999", count: 200 });
  assert.notDeepEqual(a, b);
});

test("runSimulation is reproducible and counts sum to total", () => {
  const personas = generatePersonas(salon.audience, { seed: "2701", count: 1000 });
  const offer = salon.offers.find((o) => o.id === "v4");
  const r1 = runSimulation(personas, offer, "2701");
  const r2 = runSimulation(personas, offer, "2701");
  assert.equal(r1.counts.BUY, r2.counts.BUY);
  const sum = r1.counts.BUY + r1.counts.REFER + r1.counts.LATER + r1.counts.REJECT;
  assert.equal(sum, 1000);
});

test("every result has a valid status and 0..100 score", () => {
  const personas = generatePersonas(salon.audience, { seed: "2701", count: 300 });
  const rng = makeRandom(mulberry32(hashSeed("x")));
  for (const p of personas) {
    const r = evaluatePurchase(p, salon.offers[0], rng);
    assert.ok(["BUY", "REFER", "LATER", "REJECT"].includes(r.status));
    assert.ok(r.score >= 0 && r.score <= 100);
  }
});

test("a wildly overpriced subscription is rejected on budget", () => {
  const personas = generatePersonas(salon.audience, { seed: "2701", count: 300 });
  const pricey = { ...salon.offers[0], price: 99999, billing: "subscription" };
  const { counts } = runSimulation(personas, pricey, "2701");
  assert.equal(counts.BUY, 0);
});
