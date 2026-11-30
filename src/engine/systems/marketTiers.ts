// MARKET-02: a market in tiers, as the V3 market panel shows it. Read-only (no simulation effect), the same for
// every country: the owner (home states, joined to the capital by land through its own states, and overseas
// states it has annexed), customs-union members, subjects trading inside the market by type, and subjects of
// market members that keep a market of their own.
import { data } from '../data/db';
import type { GameState } from '../types';
import { marketChain, marketOf, marketOwner } from './economy';
import { strategicRegionOf } from './strategicRegions';

/**
 * V3 incorporated / unincorporated states, derived (no stored flag): a state is incorporated when it is joined to
 * the capital by land through the country's own states, or lies in the capital's strategic region (Ireland, Corsica,
 * the Danish isles), or its main culture is the capital's. Everything else (Malta, Algeria, Cuba, Java) is an
 * unincorporated colonial state. Read-only: it describes the market, it does not change the simulation.
 */
export const INCORPORATION = { seaKm: 250 } as const;
export function incorporation(st: GameState, id: string): { incorporated: string[]; unincorporated: string[] } {
  const c = st.countries[id]; if (!c) return { incorporated: [], unincorporated: [] };
  const { home, overseas } = homeAndOverseas(st, id); const d = data();
  const capR = st.regions.find((r) => r.id === c.capital); const sr = strategicRegionOf(c.capital);
  const culture = new Map(st.regions.map((r) => [r.id, r.culture]));
  const inc = new Set(home.concat(overseas.filter((r) => strategicRegionOf(r) === sr || (capR && culture.get(r) === capR.culture))));
  // then grow: an overseas state next to an incorporated one, by land or a short sea crossing (Holstein, Cyprus)
  for (let changed = true; changed;) {
    changed = false;
    for (const r of overseas) {
      if (inc.has(r)) continue; const i = d.regionIndex.get(r) ?? -1;
      if ((d.landNeighbors[i] ?? []).some((n) => inc.has(n)) || (d.seaNeighbors[i] ?? []).some((n) => n.km <= INCORPORATION.seaKm && inc.has(n.r))) { inc.add(r); changed = true; }
    }
  }
  return { incorporated: [...home, ...overseas.filter((r) => inc.has(r))], unincorporated: overseas.filter((r) => !inc.has(r)) };
}

/** The owner's states split into home (land-connected to the capital through its own states) and overseas. */
export function homeAndOverseas(st: GameState, id: string): { home: string[]; overseas: string[] } {
  const c = st.countries[id]; const own = st.regions.filter((r) => r.owner === id).map((r) => r.id);
  if (!c || !own.length) return { home: [], overseas: [] };
  const mine = new Set(own); const d = data();
  const start = mine.has(c.capital) ? c.capital : own[0];
  const seen = new Set([start]); const q = [start];
  while (q.length) { const r = q.pop()!; for (const n of d.landNeighbors[d.regionIndex.get(r) ?? -1] ?? []) if (mine.has(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
  return { home: own.filter((r) => seen.has(r)), overseas: own.filter((r) => !seen.has(r)) };
}

export interface MarketTiers {
  market: string; owner: string;
  /** V3 incorporated and unincorporated (colonial) states of the owner. */
  incorporated: number; unincorporated: number;
  union: string[];
  /** Subjects in the market by subject type; `via` is the subject they come through when it is not the owner. */
  subjects: { type: string; members: { id: string; via: string | null }[] }[];
  /** Subjects of market members that keep their own market (personal unions, tributaries, autonomous vassals). */
  outside: { id: string; type: string }[];
}
const ORDER = ['dominion', 'protectorate', 'chartered_company', 'colony', 'princely_state', 'puppet', 'vassal'];

export function marketTiers(st: GameState, market: string): MarketTiers | null {
  const owner = marketOwner(st, market); if (!owner) return null;
  const members = Object.values(st.countries).filter((c) => c.alive && marketOf(st, c) === market).map((c) => c.id);
  const inc = incorporation(st, owner);
  const union = members.filter((m) => m !== owner && st.countries[m].customsUnion === market);
  const by = new Map<string, { id: string; via: string | null }[]>();
  for (const m of members) {
    if (m === owner || union.includes(m)) continue;
    const ch = marketChain(st, st.countries[m]); const t = st.countries[m].subjectType ?? 'vassal';
    by.set(t, [...(by.get(t) ?? []), { id: m, via: ch.length > 2 ? ch[1] : null }]);
  }
  const subjects = [...by.entries()].sort((a, b) => (ORDER.indexOf(a[0]) + 99) % 99 - (ORDER.indexOf(b[0]) + 99) % 99 || a[0].localeCompare(b[0])).map(([type, ms]) => ({ type, members: ms }));
  const outside = Object.values(st.countries).filter((c) => c.alive && c.overlord && members.includes(c.overlord) && !members.includes(c.id)).map((c) => ({ id: c.id, type: c.subjectType ?? '' }));
  return { market, owner, incorporated: inc.incorporated.length, unincorporated: inc.unincorporated.length, union, subjects, outside };
}
