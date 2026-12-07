// INFLUENCE-01: diplomatic influence (V3 reference: a country's diplomatic capacity is limited; alliances, pacts,
// guarantees, subjects and declared interests each tie up part of it, and a country without spare capacity cannot
// take on new commitments). Original rules and numbers.
// - Capacity: a base, more for a great power, more for a larger economy, more with long-distance communication
//   (INFLUENCE-02: the telegraph and radio telegraphy each add INFLUENCE.tech).
// - Use: bilateral alliances, guarantees (other than those a treaty already carries), treaties in force, subjects,
//   declared interests and ongoing relations actions (DIPACT-01). Historical bloc treaties (source 'bloc:' / 'pbloc:') are not counted: they are recorded
//   arrangements, and power-bloc membership has its own rules.
// - Effects: a new alliance, treaty, guarantee or interest that would exceed the capacity is refused (both parties
//   must have room for an alliance or a treaty). An AI country over its capacity (its capacity fell, or it was
//   over before this rule) lets go of its weakest commitment once a year: a declared interest, else the bilateral
//   alliance with the lowest relations (never with a co-belligerent in a war). Treaties run out on their own terms.
// Deterministic; no draws from the simulation RNG.
import type { Country, GameState } from '../types';
import { allied, breakAlliance, greatPowers } from './diplomacy';
import { getRel } from '../core';
import { hash } from './commanders';

export const INFLUENCE = {
  base: 10, greatPower: 30, gdpFactor: 2, gdpMax: 20,
  alliance: 6, guarantee: 3, pact: 3, subject: 2, interest: 4, relations: 2,
  tech: { telegraph: 5, radio_telegraphy: 5 } as Record<string, number>,
} as const;
export type InfluenceItem = 'alliance' | 'guarantee' | 'pact' | 'subject' | 'interest' | 'relations';

export interface InfluenceUse { alliance: number; guarantee: number; pact: number; subject: number; interest: number; relations: number; total: number }

const counted = (source?: string) => !source?.startsWith('bloc:') && !source?.startsWith('pbloc:');

export function influenceCapacity(st: GameState, c: Country): number {
  return INFLUENCE.base + (greatPowers(st).includes(c.id) ? INFLUENCE.greatPower : 0) + Math.min(INFLUENCE.gdpMax, INFLUENCE.gdpFactor * Math.sqrt(Math.max(0, c.gdp) / 1e9))
    + Object.entries(INFLUENCE.tech).reduce((s, [t, v]) => s + (c.techs.includes(t) ? v : 0), 0);
}

/** Influence tied up by every alive country, in one pass over treaties, pacts and countries. */
export function influenceTable(st: GameState): Map<string, InfluenceUse> {
  const m = new Map<string, InfluenceUse>();
  const get = (id: string) => { let u = m.get(id); if (!u) m.set(id, (u = { alliance: 0, guarantee: 0, pact: 0, subject: 0, interest: 0, relations: 0, total: 0 })); return u; };
  const add = (id: string, k: InfluenceItem) => { const u = get(id); u[k] += INFLUENCE[k]; u.total += INFLUENCE[k]; };
  const pactPairs = new Set<string>();
  for (const p of st.pacts ?? []) if (p.until > st.tick) { add(p.a, 'pact'); add(p.b, 'pact'); pactPairs.add(`${p.a}|${p.b}`); pactPairs.add(`${p.b}|${p.a}`); }
  for (const t of st.treaties) {
    if (!counted(t.source)) continue;
    if (t.type === 'alliance' && t.members.length === 2) { add(t.members[0], 'alliance'); add(t.members[1], 'alliance'); }
    if (t.type === 'guarantee' && !pactPairs.has(`${t.members[0]}|${t.members[1]}`)) add(t.members[0], 'guarantee');
  }
  for (const c of Object.values(st.countries)) {
    if (!c.alive) continue;
    get(c.id);
    if (c.overlord) add(c.overlord, 'subject');
    for (let i = 0; i < (c.interests?.length ?? 0); i++) add(c.id, 'interest');
    for (let i = 0; i < Object.keys(c.relActions ?? {}).length; i++) add(c.id, 'relations'); // DIPACT-01
  }
  return m;
}
export const influenceUse = (st: GameState, c: Country): InfluenceUse => influenceTable(st).get(c.id) ?? { alliance: 0, guarantee: 0, pact: 0, subject: 0, interest: 0, relations: 0, total: 0 };

/** Why `who` cannot take on a commitment of this kind now (null when it has room). */
export function influenceBlocker(st: GameState, who: string, item: InfluenceItem, table?: Map<string, InfluenceUse>): string | null {
  const c = st.countries[who]; if (!c) return 'Unknown country';
  const use = (table ?? influenceTable(st)).get(who)?.total ?? 0;
  return use + INFLUENCE[item] > influenceCapacity(st, c) + 1e-9 ? `${c.name} lacks diplomatic influence` : null;
}
/** Record a new commitment in a table kept across one system pass. */
export function chargeInfluence(table: Map<string, InfluenceUse>, who: string, item: InfluenceItem): void {
  const u = table.get(who); if (u) { u[item] += INFLUENCE[item]; u.total += INFLUENCE[item]; }
}
/** How many declared interests fit beside the country's other commitments. */
export function interestRoom(st: GameState, c: Country, table?: Map<string, InfluenceUse>): number {
  const u = (table ?? influenceTable(st)).get(c.id);
  const other = (u?.total ?? 0) - (u?.interest ?? 0);
  return Math.max(0, Math.floor((influenceCapacity(st, c) - other + 1e-9) / INFLUENCE.interest));
}

const coBelligerents = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.attackers.members.includes(b)) || (w.defenders.members.includes(a) && w.defenders.members.includes(b)));

/** Yearly (staggered): an AI country over its capacity lets go of one commitment. */
export function influenceMonth(st: GameState): void {
  let table: Map<string, InfluenceUse> | null = null;
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.id === st.player || (st.tick + hash(`${c.id}|influence`)) % 12 !== 0) continue;
    table ??= influenceTable(st);
    const u = table.get(c.id); if (!u || u.total <= influenceCapacity(st, c) + 1e-9) continue;
    if (c.interests?.length) {
      c.interests = c.interests.slice(0, -1); if (!c.interests.length) delete c.interests;
      u.interest -= INFLUENCE.interest; u.total -= INFLUENCE.interest;
      continue;
    }
    let worst: string | null = null, wr = Infinity;
    for (const t of st.treaties) {
      if (t.type !== 'alliance' || t.members.length !== 2 || !t.members.includes(c.id) || !counted(t.source)) continue;
      const o = t.members[0] === c.id ? t.members[1] : t.members[0];
      if (coBelligerents(st, c.id, o)) continue;
      const r = getRel(st, c.id, o);
      if (r < wr || (r === wr && worst !== null && o < worst)) { wr = r; worst = o; }
    }
    if (worst && allied(st, c.id, worst)) {
      breakAlliance(st, c.id, worst);
      u.alliance -= INFLUENCE.alliance; u.total -= INFLUENCE.alliance;
      const v = table.get(worst); if (v) { v.alliance -= INFLUENCE.alliance; v.total -= INFLUENCE.alliance; }
    }
  }
}
