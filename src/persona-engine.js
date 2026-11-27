// Persona engine: builds a reproducible population from a scenario's audience spec.
// Scenario-driven — no hard-coded interests/pains here; they come from the scenario.

import { mulberry32, hashSeed, makeRandom } from "./rng.js";

const MINDSETS = ["frugal", "value_seeker", "impulsive", "skeptical"];

const DEFAULT_MINDSET_DIST = {
  frugal: 0.32,
  value_seeker: 0.33,
  skeptical: 0.2,
  impulsive: 0.15,
};

const FALLBACK_NAMES = [
  "ต้น", "เมย์", "บอส", "แพรว", "เจมส์", "นุ่น", "ก้อง", "มิ้นท์", "เอก", "ฟ้า",
  "เบียร์", "ออม", "พีท", "แป้ง", "นิว", "เต้ย", "พลอย", "โอ๊ต", "กิ๊ฟ", "วิน",
];

function pickMindset(rng, dist) {
  const entries = MINDSETS.map((id) => ({ id, weight: dist[id] ?? 0 }));
  return rng.weighted(entries).id;
}

/**
 * @param {object} audience  scenario.audience
 * @param {object} opts  { seed, count }
 * @returns {Array} personas
 */
export function generatePersonas(audience, { seed = "2701", count = 1000 } = {}) {
  const rng = makeRandom(mulberry32(hashSeed(seed)));
  const names = audience.names?.length ? audience.names : FALLBACK_NAMES;
  const interests = audience.interests ?? [];
  const pains = audience.pains ?? [];
  const segments = audience.segments ?? [{ name: "ทั่วไป", share: 1 }];
  const ageRange = audience.ageRange ?? [18, 60];
  const budgetRange = audience.monthlyBudgetRange ?? [1500, 5500];
  const mindsetDist = audience.mindsetDist ?? DEFAULT_MINDSET_DIST;

  const pool = [];
  for (let i = 1; i <= count; i++) {
    const segment = rng.weighted(segments);
    const age = rng.int(ageRange[0], ageRange[1]);

    const [bMin, bMax] = segment.monthlyBudgetRange ?? budgetRange;
    const monthly = Math.round(rng.float(bMin, bMax) / 100) * 100;
    const maxSingle = Math.max(100, Math.round((monthly * rng.float(0.15, 0.4)) / 50) * 50);

    const interestCount = Math.min(interests.length, 2 + rng.int(0, 1));
    const painCount = Math.min(pains.length, 2);

    pool.push({
      id: i,
      name: `${names[i % names.length]} #${i}`,
      age,
      segment: segment.name,
      mindset: pickMindset(rng, mindsetDist),
      monthlyBudget: monthly,
      maxSingle,
      interests: rng.sample(interests, interestCount),
      pains: rng.sample(pains, painCount),
      riskTolerance: Number(rng.float(0.15, 0.9).toFixed(2)),
      inertia: Number(rng.float(0.2, 0.9).toFixed(2)),
      sociability: Number(rng.float(0.2, 1.0).toFixed(2)),
    });
  }
  return pool;
}

export { MINDSETS };
