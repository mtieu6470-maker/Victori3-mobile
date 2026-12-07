// WS-01: war support (V3 reference: each side of a war has a war support that falls with occupation, losses,
// a losing war and time; a side whose support collapses gives up, and a war without support stirs unrest at home).
// Original rules and numbers. Support runs from -100 to 100 and is computed monthly from causes the player can read:
// - exhaustion: the most exhausted member's war exhaustion (casualties, mobilisation);
// - occupation: the share of the side's population under enemy control, and its leader's capital;
// - the war's course: the side's war score (losing costs more than winning gains);
// - duration: a long war wears support down after two years;
// - homeland: the defenders rally in defence of their soil.
// WS-02: each member also has its own support (its own exhaustion, occupation and capital). A member other than the
// war leader whose own support falls to WS.capitulate while its side is clearly losing makes a separate peace.
// Effects: a side at or below WS.capitulate while clearly losing (war score beyond WS.losingScore) gives up (in addition to the war-score rules); a member of a
// side with negative support suffers more radicalism and lower army morale.
// Deterministic; no draws from the simulation RNG.
import { data } from '../data/db';
import { clamp } from '../core';
import type { GameState, War } from '../types';

export const WS = {
  exhaustion: 1, occupation: 150, capital: 30, losing: 0.6, winning: 0.2,
  durationFrom: 24, perMonth: 0.5, durationMax: 40, homeland: 15,
  capitulate: -50, losingScore: 10, radical: 0.1, morale: 0.1,
} as const;

export interface WarSupportParts { exhaustion: number; occupation: number; capital: number; course: number; duration: number; homeland: number; total: number }

export function warSupportParts(st: GameState, w: War, side: 'a' | 'd'): WarSupportParts {
  const own = side === 'a' ? w.attackers : w.defenders;
  return warSupportFor(st, w, side, own.members, own.leader);
}
/** WS-02: one member's own war support (its own exhaustion, occupation and capital; the side's course and duration). */
export function memberSupport(st: GameState, w: War, id: string): WarSupportParts {
  return warSupportFor(st, w, w.defenders.members.includes(id) ? 'd' : 'a', [id], id);
}
function warSupportFor(st: GameState, w: War, side: 'a' | 'd', members: string[], leader: string): WarSupportParts {
  const d = data();
  const enemy = side === 'a' ? w.defenders : w.attackers;
  const own = { members, leader };
  const ownSet = new Set(own.members), enemySet = new Set(enemy.members);
  let pop = 0, occ = 0;
  for (const r of st.regions) if (ownSet.has(r.owner)) { pop += r.pop; if (enemySet.has(r.controller)) occ += r.pop; }
  const ex = Math.max(0, ...own.members.map((m) => st.countries[m]?.warExhaustion ?? 0));
  const lead = st.countries[own.leader];
  const capReg = lead ? st.regions[d.regionIndex.get(lead.capital) ?? -1] : undefined;
  const score = side === 'a' ? w.score : -w.score;
  const parts = {
    exhaustion: -ex * WS.exhaustion,
    occupation: -(occ / Math.max(1, pop)) * WS.occupation,
    capital: capReg && enemySet.has(capReg.controller) ? -WS.capital : 0,
    course: score < 0 ? score * WS.losing : score * WS.winning,
    duration: -Math.min(WS.durationMax, Math.max(0, st.tick - w.start - WS.durationFrom) * WS.perMonth),
    homeland: side === 'd' ? WS.homeland : 0,
  };
  const total = clamp(100 + parts.exhaustion + parts.occupation + parts.capital + parts.course + parts.duration + parts.homeland, -100, 100);
  return { ...parts, total };
}

/** Recompute both sides' support (called by the war's monthly step). */
export function updateWarSupport(st: GameState, w: War): void {
  w.support = { a: Math.round(warSupportParts(st, w, 'a').total * 10) / 10, d: Math.round(warSupportParts(st, w, 'd').total * 10) / 10 };
}

/** The side that wins because the other's support has collapsed while it is clearly losing (null when none). */
export function supportCollapse(w: War): 'attackers' | 'defenders' | null {
  if (!w.support) return null;
  if (w.support.d <= WS.capitulate && w.score > WS.losingScore) return 'attackers';
  if (w.support.a <= WS.capitulate && w.score < -WS.losingScore) return 'defenders';
  return null;
}

/** The lowest war support among the wars a country fights (100 at peace or before the first monthly update). */
export function lowestWarSupport(st: GameState, id: string): number {
  let low = 100;
  for (const w of st.wars) {
    if (!w.support) continue;
    if (w.attackers.members.includes(id)) low = Math.min(low, w.support.a);
    else if (w.defenders.members.includes(id)) low = Math.min(low, w.support.d);
  }
  return low;
}
/** Extra radicalism target (0..WS.radical) from a war the country no longer supports. */
export const warWeariness = (st: GameState, id: string): number => Math.max(0, -lowestWarSupport(st, id)) / 100 * WS.radical;
