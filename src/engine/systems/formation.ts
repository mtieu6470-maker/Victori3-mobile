// FORM-01: forming a nation-state (V3 reference: a country of a divided nation proclaims the united nation once it
// holds enough of the nation's homeland). Original rules and numbers:
// - the formable nations are the ones the political-entity registry marks formable: Germany, Italy, Romania;
// - a candidate is a sovereign country (not a subject, not decentralised) whose capital culture belongs to the nation;
// - it may form the nation when it holds, itself or through its subjects, FORM.minShare of the population of the
//   nation's homeland (every region whose culture belongs to the nation, whoever holds it);
// - forming renames the country, merges its subjects of the same nation into it, raises prestige and legitimacy and
//   lays claim to the rest of the homeland (not to other states' capitals). A nation forms once: it counts as formed
//   while the state that formed it, or a state created for it (e.g. Romania by the union of the principalities),
//   exists.
// - The AI forms the nation as soon as it can in Sandbox. In Historical Mode the record drives AI unifications
//   (settlements, regime changes and decision windows; a unification regime change marks the nation formed); the
//   player, who is exempt from the recorded unification of its own country, forms the nation by this rule.
// Deterministic; no draws from the simulation RNG.
import { data } from '../data/db';
import { addRel, clamp, log } from '../core';
import { annexCountry } from '../world';
import { coreNationOf } from './population';
import type { Country, GameState, WarGoal } from '../types';

export const FORM = { minShare: 0.5, prestige: 20, legitimacy: 10, leadShare: 0.15, targetShare: 0.5, backerPrestige: 10, backerRelation: 20, backerThreat: 0.8 } as const;
export interface Formable { id: string; nation: string; name_en: string; name_vi: string; regime: string | null }
export const FORMABLES: readonly Formable[] = [
  { id: 'GER', nation: 'german', name_en: 'Germany', name_vi: 'Đức', regime: 'GER-1871-01' },
  { id: 'ITA', nation: 'italian', name_en: 'Italy', name_vi: 'Ý', regime: 'ITA-1861-03' },
  { id: 'ROM', nation: 'romanian', name_en: 'Romania', name_vi: 'Romania', regime: null },
];
export const formableById = (id: string): Formable | undefined => FORMABLES.find((f) => f.id === id);

export interface Homeland { total: number; own: number; subjects: number; share: number; holders: { id: string; pop: number }[] }
/** The nation's homeland and how much of it a country holds, itself and through its subjects; the other holders. */
export function homelandOf(st: GameState, id: string, nation: string): Homeland {
  const d = data(); let total = 0, own = 0, subjects = 0; const by = new Map<string, number>();
  for (const r of st.regions) {
    if (d.cultureNation.get(r.culture) !== nation) continue;
    total += r.pop;
    if (r.owner === id) { own += r.pop; continue; }
    if (st.countries[r.owner]?.overlord === id) subjects += r.pop;
    by.set(r.owner, (by.get(r.owner) ?? 0) + r.pop);
  }
  const holders = [...by.entries()].map(([k, pop]) => ({ id: k, pop })).sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id));
  return { total, own, subjects, share: total > 0 ? (own + subjects) / total : 0, holders };
}

/** The state that formed the nation, or one created for it (null when none exists now). */
export function formedBy(st: GameState, f: Formable): string | null {
  const id = st.formedNations?.[f.id];
  if (id && st.countries[id]?.alive) return id;
  return st.countries[f.id]?.alive ? f.id : null;
}

/** The formable nations of a country's own nation (formed or not). */
export const formablesOf = (st: GameState, c: Country): Formable[] => { const n = coreNationOf(st, c); return n ? FORMABLES.filter((f) => f.nation === n) : []; };

export function formationBlocker(st: GameState, c: Country, f: Formable): string | null {
  if (!c.alive || c.decentralized) return 'No government';
  if (coreNationOf(st, c) !== f.nation) return 'Not of this nation';
  const by = formedBy(st, f); if (by) return by === c.id ? 'Already formed' : 'Formed by another state';
  if (c.overlord) return 'A subject cannot form a nation';
  if (homelandOf(st, c.id, f.nation).share < FORM.minShare) return 'Holds too little of the homeland';
  return null;
}

/** Proclaims the united nation (see the header); returns why not, or null when done. */
export function formNation(st: GameState, c: Country, f: Formable): string | null {
  const why = formationBlocker(st, c, f); if (why) return why;
  const old = c.name, oldVi = c.nameVi;
  // the unification merges the subjects of the same nation
  for (const s of Object.values(st.countries).sort((a, b) => a.id.localeCompare(b.id)))
    if (s.alive && s.overlord === c.id && !s.decentralized && coreNationOf(st, s) === f.nation) annexCountry(st, s.id, c.id, `unification of ${f.name_en}`);
  c.name = f.name_en; c.nameVi = f.name_vi;
  c.color = data().entity.get(f.id)?.color ?? c.color; // FORM-02: the nation's own map colour
  c.prestige += FORM.prestige;
  c.legitimacy = clamp(c.legitimacy + FORM.legitimacy, 0, 100);
  // claims on the rest of the homeland, except other states' capitals
  const d = data(); const caps = new Set(Object.values(st.countries).filter((o) => o.alive).map((o) => o.capital));
  for (const r of st.regions) if (r.owner !== c.id && !caps.has(r.id) && d.cultureNation.get(r.culture) === f.nation && !c.claims.includes(r.id)) c.claims.push(r.id);
  (st.formedNations ??= {})[f.id] = c.id;
  // FORM-03: the powers that backed the unification share in its prestige
  for (const p of st.pacts ?? []) if (p.until > st.tick) for (const ar of p.articles) if (ar.type === 'unification_support' && ar.to === c.id && st.countries[ar.from]?.alive) { st.countries[ar.from].prestige += FORM.backerPrestige; addRel(st, ar.from, c.id, FORM.backerRelation); }
  log(st, { type: 'state', text: `${old} proclaims the unified ${f.name_en}.`, textVi: `${oldVi} tuyên bố thống nhất, lập nên nước ${f.name_vi}.`, actors: [c.id] });
  return null;
}

/**
 * FORM-02 (V3 reference: the leader of a nation's unification may demand that a whole state of the same nation join
 * it; the unification war goal). Original rules: the leader is a sovereign country of the nation that holds
 * FORM.leadShare of the homeland (or that formed the nation, to gather what is left); the target is a state of the
 * same nation (its capital culture belongs to it) whose own people are mostly of the nation (FORM.targetShare), so a
 * multinational empire whose capital happens to be of the nation cannot be annexed this way. Infamy is low
 * (diplomacy.ts GOAL_INFAMY). On a won war the state is annexed whole (military.ts).
 */
export function unificationOf(st: GameState, c: Country): Formable | null {
  if (!c.alive || c.decentralized || c.overlord) return null;
  for (const f of formablesOf(st, c)) {
    const by = formedBy(st, f);
    if (by === c.id || (!by && homelandOf(st, c.id, f.nation).share >= FORM.leadShare)) return f;
  }
  return null;
}
/** FORM-03: a unification demand of `by`: a whole state of its nation (unify_state), or lands of its nation held by
 *  another state (a conquest whose regions all belong to the nation, e.g. Lombardy for Sardinia in 1859). */
export function unificationDemand(st: GameState, by: string, goals: WarGoal[]): boolean {
  const c = st.countries[by]; const f = c ? unificationOf(st, c) : null; if (!f) return false;
  const d = data();
  return goals.some((g) => g.by === by && (g.type === 'unify_state' || (g.type === 'conquer' && !!g.regions?.length && g.regions.every((rid) => { const r = st.regions[d.regionIndex.get(rid) ?? -1]; return !!r && d.cultureNation.get(r.culture) === f.nation; }))));
}
/** Share of a country's own population that belongs to the nation. */
export function nationShareOf(st: GameState, id: string, nation: string): number {
  const d = data(); let pop = 0, n = 0;
  for (const r of st.regions) if (r.owner === id) { pop += r.pop; if (d.cultureNation.get(r.culture) === nation) n += r.pop; }
  return pop > 0 ? n / pop : 0;
}
export function unifyBlocker(st: GameState, by: string, target: string): string | null {
  const c = st.countries[by], t = st.countries[target];
  if (!c?.alive || !t?.alive || by === target) return 'Invalid countries';
  const f = unificationOf(st, c); if (!f) return 'Not leading a unification';
  if (t.decentralized || coreNationOf(st, t) !== f.nation || nationShareOf(st, target, f.nation) < FORM.targetShare) return 'Not a state of the nation';
  return null;
}

/** A unification regime change of the historical record (e.g. the German Empire in 1871) marks the nation formed. */
export function markFormedByRegime(st: GameState, regimeId: string, countryId: string): void {
  const f = FORMABLES.find((x) => x.regime === regimeId); if (!f) return;
  (st.formedNations ??= {})[f.id] = countryId;
  const c = st.countries[countryId], col = data().entity.get(f.id)?.color; if (c && col) c.color = col;
}

/** Monthly: an AI country forms its nation as soon as it can (Sandbox; the record drives AI unifications in Historical Mode). */
export function formationMonth(st: GameState): void {
  if (st.mode === 'historical') return;
  for (const f of FORMABLES) {
    if (formedBy(st, f)) continue;
    const cands = Object.values(st.countries).filter((c) => c.alive && !c.decentralized && !c.overlord && c.id !== st.player && coreNationOf(st, c) === f.nation).sort((a, b) => a.id.localeCompare(b.id));
    for (const c of cands) if (!formationBlocker(st, c, f)) { formNation(st, c, f); break; }
  }
}
