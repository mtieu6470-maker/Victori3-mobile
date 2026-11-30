// REVOLT-01: local uprisings (V3 turmoil reference; original rules and numbers). A state whose people are radical,
// poor (low standard of living) or hungry can rise: bread riots, peasant revolts, nationalist risings, political
// insurrections. While it lasts the state's production falls and the government loses legitimacy. The government
// answers: concessions (cost money, calm the state) or repression (cost lives and anger the neighbours' states).
// The AI answers by its own rule; the player decides (an unanswered revolt is repressed by the local forces after a
// while, at the repression cost). Chances use a hash of seed, month and state, not the game's random stream, so
// adding revolts does not shift any other random outcome. Deterministic.
import { clamp, log, newId } from '../core';
import { data } from '../data/db';
import type { Country, GameState, Region } from '../types';
import { regionsOf } from '../cache';

export type RevoltCause = 'hunger' | 'poverty' | 'nationalist' | 'political';
export interface Revolt { id: string; country: string; region: string; cause: RevoltCause; start: number; until: number; strength: number }

/** Design parameters. Chance per month = rate × (radical − threshold) × (1 + famine) × (poor ? poorBoost : 1). */
export const REVOLT = {
  threshold: 0.2, rate: 0.06, poorSol: 0.35, poorBoost: 1.6,
  minMonths: 3, maxMonths: 9,
  /** Production of the state while it lasts: × (1 − hit × strength). */
  hit: 0.5,
  legitimacy: 3, maxActivePerCountry: 3,
  concede: { costMonths: 6, radical: -0.2, legitimacy: 1 },
  repress: { pop: 0.004, radical: -0.1, neighbourRadical: 0.03, legitimacy: -2 },
  /** Months the local forces wait for the player before repressing on their own. */
  playerGrace: 3,
} as const;

export const CAUSE_VI: Record<RevoltCause, string> = { hunger: 'bạo loạn đói', poverty: 'nổi dậy của dân nghèo', nationalist: 'khởi nghĩa dân tộc', political: 'khởi nghĩa chính trị' };
const CAUSE_EN: Record<RevoltCause, string> = { hunger: 'bread riots', poverty: 'a rising of the poor', nationalist: 'a nationalist rising', political: 'a political insurrection' };

const revolts = (st: GameState) => (st.revolts ??= []);
export const revoltsOf = (st: GameState, c: string) => (st.revolts ?? []).filter((r) => r.country === c);
export const revoltIn = (st: GameState, region: string) => (st.revolts ?? []).find((r) => r.region === region);
/** Production factor of a state (1 when calm). */
export function revoltFactor(st: GameState, regionId: string): number { const v = revoltIn(st, regionId); return v ? 1 - REVOLT.hit * v.strength : 1; }

/** Deterministic 0..1 from seed, month and state index (does not touch st.rng). */
export function revoltRoll(seed: number, tick: number, idx: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (tick + 0x7f4a7c15), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (idx * 0x27d4eb2f), 0xc2b2ae35) >>> 0; h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function causeOf(r: Region): RevoltCause {
  const famine = (r as Region & { famine?: number }).famine ?? 0;
  if (famine > 0.2) return 'hunger';
  if (r.nationalism > 0.4) return 'nationalist';
  if (r.sol < REVOLT.poorSol) return 'poverty';
  return 'political';
}
/** Monthly chance that a state rises (0 when calm). */
export function revoltChance(r: Region): number {
  if (r.radical <= REVOLT.threshold) return 0;
  const famine = (r as Region & { famine?: number }).famine ?? 0;
  return clamp(REVOLT.rate * (r.radical - REVOLT.threshold) * (1 + famine) * (r.sol < REVOLT.poorSol ? REVOLT.poorBoost : 1), 0, 0.5);
}

const nm = (id: string) => data().region.get(id)?.name ?? id;
function end(st: GameState, v: Revolt) { st.revolts = revolts(st).filter((x) => x !== v); if (!st.revolts.length) delete st.revolts; }

/** The government's answer. Returns null when done, else the reason. */
export function answerRevolt(st: GameState, c: Country, revoltId: string, how: 'concede' | 'repress'): string | null {
  const v = (st.revolts ?? []).find((x) => x.id === revoltId && x.country === c.id); if (!v) return 'No such revolt';
  const r = st.regions[data().regionIndex.get(v.region) ?? -1]; if (!r) { end(st, v); return null; }
  if (how === 'concede') {
    const cost = concessionCost(c);
    if (c.treasury < cost) return 'Not enough money for concessions';
    c.treasury -= cost; r.radical = clamp(r.radical + REVOLT.concede.radical, 0, 0.95); c.legitimacy = clamp(c.legitimacy + REVOLT.concede.legitimacy, 0, 100);
    log(st, { type: 'revolution', text: `${c.name} makes concessions in ${nm(v.region)}; the unrest subsides.`, textVi: `${c.nameVi} nhượng bộ ở ${nm(v.region)}; bất ổn lắng xuống.`, actors: [c.id] });
  } else {
    r.pop *= 1 - REVOLT.repress.pop * (0.5 + v.strength); r.radical = clamp(r.radical + REVOLT.repress.radical, 0, 0.95);
    c.legitimacy = clamp(c.legitimacy + REVOLT.repress.legitimacy, 0, 100);
    const d = data(); for (const n of d.landNeighbors[d.regionIndex.get(r.id) ?? -1] ?? []) { const nr = st.regions[d.regionIndex.get(n) ?? -1]; if (nr && nr.owner === c.id) nr.radical = clamp(nr.radical + REVOLT.repress.neighbourRadical, 0, 0.95); }
    log(st, { type: 'revolution', text: `${c.name} crushes the rising in ${nm(v.region)}.`, textVi: `${c.nameVi} đàn áp cuộc nổi dậy ở ${nm(v.region)}.`, actors: [c.id] });
  }
  end(st, v); return null;
}
export const concessionCost = (c: Country) => Math.max(0, c.income) * REVOLT.concede.costMonths / 12 * 0.5;

/** How the AI answers: autocracies and broke governments repress; others concede when they can pay. */
function aiAnswer(st: GameState, c: Country, v: Revolt) {
  const autocratic = c.laws.power === 'autocracy' || c.laws.power === 'one_party_state' || c.laws.power === 'theocracy';
  answerRevolt(st, c, v.id, autocratic || c.treasury < concessionCost(c) ? 'repress' : 'concede');
}

export function revoltsMonth(st: GameState): void {
  // running revolts: answers, expiry
  for (const v of [...(st.revolts ?? [])]) {
    const c = st.countries[v.country]; const r = st.regions[data().regionIndex.get(v.region) ?? -1];
    if (!c?.alive || !r || r.owner !== v.country) { end(st, v); continue; }
    if (c.id !== st.player) { if (st.tick > v.start) aiAnswer(st, c, v); continue; }
    if (st.tick >= v.until) { r.radical = clamp(r.radical * 0.8, 0, 0.95); end(st, v); continue; } // it burns out
    if (st.tick >= v.start + REVOLT.playerGrace) answerRevolt(st, c, v.id, 'repress'); // the local forces act
  }
  // new revolts
  const d = data();
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized) continue;
    let active = revoltsOf(st, c.id).length; if (active >= REVOLT.maxActivePerCountry) continue;
    for (const r of regionsOf(st, c.id)) {
      if (active >= REVOLT.maxActivePerCountry) break;
      const p = revoltChance(r); if (p <= 0 || revoltIn(st, r.id)) continue;
      const idx = d.regionIndex.get(r.id) ?? 0;
      if (revoltRoll(st.seed, st.tick, idx) >= p) continue;
      const strength = clamp((r.radical - REVOLT.threshold) / (0.95 - REVOLT.threshold) + 0.3, 0.3, 1);
      const months = REVOLT.minMonths + Math.floor(revoltRoll(st.seed + 1, st.tick, idx) * (REVOLT.maxMonths - REVOLT.minMonths + 1));
      const cause = causeOf(r);
      revolts(st).push({ id: newId(st, 'revolt'), country: c.id, region: r.id, cause, start: st.tick, until: st.tick + months, strength });
      c.legitimacy = clamp(c.legitimacy - REVOLT.legitimacy, 0, 100); active++;
      log(st, { type: 'revolution', text: `Unrest in ${c.name}: ${CAUSE_EN[cause]} in ${nm(r.id)}.`, textVi: `Bất ổn ở ${c.nameVi}: ${CAUSE_VI[cause]} tại ${nm(r.id)}.`, actors: [c.id] });
    }
  }
}
