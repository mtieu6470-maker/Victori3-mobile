// FRONT-01: fronts and front orders (V3 reference: wars are fought along fronts where generals advance or defend;
// original rules and numbers). A front is the contact line between one country of each side. Each side of a war
// has an order — advance, balanced (default) or defend — that shifts who takes the initiative in battle, the
// effectiveness of attacks and defences, and casualties. Balanced on both sides reproduces the earlier battle rule
// exactly (same random draws), so seeded campaigns are unchanged unless an order is given.
import { mobOffence } from './mobilization';
import { data } from '../data/db';
import type { GameState, War } from '../types';
import { generalFactor, leadGeneral } from './commanders';
import { armyStrength } from './military';
import { armyFactors } from './armyComposition';
import { formationFactor } from './formations';

export type FrontOrder = 'advance' | 'balanced' | 'defend';
export const ORDER = {
  advance: { initiative: 1.4, attack: 1.08, defence: 0.95, casualties: 1.15 },
  balanced: { initiative: 1, attack: 1, defence: 1, casualties: 1 },
  defend: { initiative: 0.6, attack: 0.95, defence: 1.15, casualties: 0.9 },
} as const;
export const orderOf = (w: War, side: 'a' | 'd'): FrontOrder => w.orders?.[side] ?? 'balanced';

export interface Front { a: string; d: string; contact: number; occupiedByA: number; occupiedByD: number; genA?: string; genD?: string }

/** Fronts of a war: each pair of opposing countries whose controlled land touches. */
export function frontsOf(st: GameState, w: War): Front[] {
  const d = data(); const A = new Set(w.attackers.members), D = new Set(w.defenders.members);
  const pairs = new Map<string, Front>();
  for (let i = 0; i < st.regions.length; i++) {
    const r = st.regions[i]; const ca = r.controller;
    if (!A.has(ca)) continue;
    for (const n of d.landNeighbors[i]) {
      const o = st.regions[d.regionIndex.get(n)!]; if (!D.has(o.controller)) continue;
      const k = `${ca}|${o.controller}`;
      const f = pairs.get(k) ?? { a: ca, d: o.controller, contact: 0, occupiedByA: 0, occupiedByD: 0 };
      f.contact++; pairs.set(k, f);
    }
  }
  for (const f of pairs.values()) {
    f.occupiedByA = st.regions.filter((r) => r.owner === f.d && r.controller === f.a).length;
    f.occupiedByD = st.regions.filter((r) => r.owner === f.a && r.controller === f.d).length;
    f.genA = leadGeneral(st, [f.a])?.g.name; f.genD = leadGeneral(st, [f.d])?.g.name;
  }
  return [...pairs.values()].sort((x, y) => y.contact - x.contact || x.a.localeCompare(y.a) || x.d.localeCompare(y.d));
}

/** Region indices on any front line of the wars `id` takes part in (for the map). */
export function frontRegions(st: GameState, id: string): Set<number> {
  const d = data(); const out = new Set<number>();
  for (const w of st.wars) {
    const mine = w.attackers.members.includes(id) ? w.attackers.members : w.defenders.members.includes(id) ? w.defenders.members : null;
    if (!mine) continue; const foe = new Set(mine === w.attackers.members ? w.defenders.members : w.attackers.members); const ours = new Set(mine);
    for (let i = 0; i < st.regions.length; i++) {
      const c = st.regions[i].controller; if (!ours.has(c) && !foe.has(c)) continue;
      for (const n of d.landNeighbors[i]) { const oc = st.regions[d.regionIndex.get(n)!].controller; if ((ours.has(c) && foe.has(oc)) || (foe.has(c) && ours.has(oc))) { out.add(i); break; } }
    }
  }
  return out;
}

/**
 * Estimated advantage of front `f` for the attacking side's country (−1…+1): effective strength with doctrine,
 * generals and front orders, as the battle rule weighs them (an estimate for the player, like V3's front tooltip).
 */
export function frontAdvantage(st: GameState, w: War, f: Front): { adv: number; a: number; d: number } {
  const ca = st.countries[f.a], cd = st.countries[f.d]; if (!ca || !cd) return { adv: 0, a: 0, d: 0 };
  const oa = ORDER[orderOf(w, 'a')], od = ORDER[orderOf(w, 'd')];
  const ga = leadGeneral(st, [f.a])?.g, gd = leadGeneral(st, [f.d])?.g;
  const a = armyStrength(st, ca) * armyFactors(ca).off * generalFactor(ga, true) * oa.attack * formationFactor(ca, cd.id, 'off') * mobOffence(ca); // FORM-01/02
  const d = armyStrength(st, cd) * armyFactors(cd).def * generalFactor(gd, false) * od.defence * formationFactor(cd, ca.id, 'def');
  return { adv: (a - d) / Math.max(1, Math.max(a, d)), a, d };
}
