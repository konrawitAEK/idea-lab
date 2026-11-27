// Purchase scoring. Deterministic given an rng; returns {status, code, score, reason}.
// Status: BUY | REFER | LATER | REJECT. Model adapted from the original bot_1000.

import { mulberry32, hashSeed, makeRandom } from "./rng.js";

const DEFAULT_REASONS = {
  BUDGET_SUB: (p) => `เกินงบรายเดือนที่รับไหว (งบอิสระ ${p.monthlyBudget} บ.)`,
  BUDGET_ONE: (p) => `ราคาสูงเกินเพดานต่อชิ้น (รับไหว ~${p.maxSingle} บ.)`,
  RELEVANCE: "ไม่ตรงความสนใจและไม่แก้ปัญหาของตัวเอง",
  REFER_LOW: "ตัวเองไม่ใช้ แต่เห็นคนรอบตัวน่าจะชอบเลยส่งต่อให้",
  REFER_MID: "ตัวเองยังไม่ซื้อ แต่ทักไปบอกเพื่อน/คนรู้จักที่เหมาะกว่า",
  BUY: "ตรงโจทย์ เร่งด่วน และคุ้มค่าในงบที่จ่ายไหว",
  STATUS_QUO: "ของเดิมที่ใช้อยู่ก็ยังพอไหว ยังขี้เกียจเปลี่ยนตอนนี้",
  TIMING: "ไอเดียดีนะ แต่ยังไม่รีบใช้ ขอเก็บไว้พิจารณาก่อน",
  HESITATE: "สนใจ แต่ยังขอดูรีวิวหรือเปรียบเทียบราคาก่อน",
  TRUST: "ยังไม่มั่นใจความน่าเชื่อถือของสินค้าใหม่/ผู้ขาย",
  VALUE: "ความคุ้มค่าและแรงจูงใจยังไม่พอให้จ่ายเงิน",
};

function reason(offer, key, persona) {
  const r = offer.reasons?.[key] ?? DEFAULT_REASONS[key];
  return typeof r === "function" ? r(persona) : r;
}

export function evaluatePurchase(persona, offer, rng) {
  const price = offer.price;
  let priceStrain = 0;

  if (offer.billing === "subscription") {
    const cap = offer.urgency >= 0.75 ? 0.35 : 0.25;
    if (price > persona.monthlyBudget * cap) {
      return { status: "REJECT", code: "BUDGET", score: 0, reason: reason(offer, "BUDGET_SUB", persona) };
    }
    priceStrain = (price / persona.monthlyBudget) * 40;
  } else {
    if (price > persona.maxSingle * 1.5) {
      return { status: "REJECT", code: "BUDGET", score: 0, reason: reason(offer, "BUDGET_ONE", persona) };
    }
    priceStrain = price > persona.maxSingle ? 25 : 0;
  }

  const catTags = offer.categoryTags ?? [];
  const solves = offer.solvesPains ?? [];
  // Relevance = how well the offer fits THIS persona (fraction of their own
  // interests/pains it covers), not diluted by how many tags the offer lists.
  const interestHits = persona.interests.filter((x) => catTags.includes(x)).length;
  const interestRatio = interestHits / Math.max(persona.interests.length, 1);
  const painHits = persona.pains.filter((x) => solves.includes(x)).length;
  const painRatio = painHits / Math.max(persona.pains.length, 1);

  const relevance = interestRatio * 40 + painRatio * 60;
  if (relevance < 20) {
    if (interestRatio > 0 && persona.sociability > 0.75 && rng.next() < 0.25) {
      return { status: "REFER", code: "REFER", score: Math.round(relevance), reason: reason(offer, "REFER_LOW", persona) };
    }
    return { status: "REJECT", code: "RELEVANCE", score: Math.round(relevance), reason: reason(offer, "RELEVANCE", persona) };
  }

  let multiplier = 1.0;
  if (persona.mindset === "frugal") multiplier = price > persona.maxSingle * 0.5 ? 0.55 : 0.9;
  else if (persona.mindset === "value_seeker") multiplier = painRatio >= 0.5 ? 1.15 : 0.7;
  else if (persona.mindset === "impulsive") multiplier = price <= persona.maxSingle ? 1.3 : 0.85;
  else if (persona.mindset === "skeptical") multiplier = 0.5 + offer.trust * 0.7;

  const riskPenalty = Math.max(0, (offer.novelty - persona.riskTolerance) * 28);
  const switchFriction = Math.max(0, offer.switchCost * persona.inertia * 25);
  const urgencyBonus = (offer.urgency - 0.5) * 16;
  const noise = rng.next() * 14 - 7;

  let score = relevance * multiplier - riskPenalty - switchFriction - priceStrain + urgencyBonus + noise;
  score = Math.max(0, Math.min(100, Math.round(score)));

  if (score >= 70) return { status: "BUY", code: "BUY", score, reason: reason(offer, "BUY", persona) };

  if (score >= 48) {
    if (switchFriction >= 10 && offer.urgency < 0.7)
      return { status: "LATER", code: "STATUS_QUO", score, reason: reason(offer, "STATUS_QUO", persona) };
    if (offer.urgency < 0.5) return { status: "LATER", code: "TIMING", score, reason: reason(offer, "TIMING", persona) };
    return { status: "LATER", code: "HESITATE", score, reason: reason(offer, "HESITATE", persona) };
  }

  if (relevance >= 40 && persona.sociability >= 0.65 && rng.next() < 0.35)
    return { status: "REFER", code: "REFER", score, reason: reason(offer, "REFER_MID", persona) };

  const code = riskPenalty > 10 || persona.mindset === "skeptical" ? "TRUST" : "VALUE";
  return { status: "REJECT", code, score, reason: reason(offer, code, persona) };
}

/**
 * Run a whole population through an offer. Reproducible via seed.
 * @returns {{ results, counts, total }}
 */
export function runSimulation(personas, offer, seed = "2701") {
  const rng = makeRandom(mulberry32(hashSeed(seed + "|scoring")));
  const counts = { BUY: 0, REFER: 0, LATER: 0, REJECT: 0 };
  const results = personas.map((persona) => {
    const result = evaluatePurchase(persona, offer, rng);
    counts[result.status]++;
    return { persona, result };
  });
  return { results, counts, total: personas.length };
}
