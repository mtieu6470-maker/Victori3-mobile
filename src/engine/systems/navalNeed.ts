// NAVY-CAL-01: the share of income an AI country wants to spend on its navy, from strategic needs (V3 reference: the AI
// sizes its navy by its interests overseas, its sea trade and the navies of rival powers; original rules and numbers).
// Replaces the former static `personality.naval` rule (Britain spent ~39 % of income on the navy for 190 years, Prussia
// ~3 %, so the German fleet never appeared and Britain kept four times its real 2026 fleet).
//
//   share = base + personality + historical priority + overseas + sea trade + naval race + great power, capped;
//   landlocked or decentralized countries: 0.
// Deterministic, no RNG. Parts are cached per tick only (a per-year cache made a game loaded mid-year diverge from an
// uninterrupted one: territory changes during the year were seen by one and not the other).
import { marketOf } from './economy';
import type { Country, GameState } from '../types';
import { data } from '../data/db';
import { clamp } from '../core';
import { navyCapital } from './fleet';

/** Weights (share of income per unit of each 0..1 factor) and the cap. Calibrated with tools/navy-calib.ts. */
export const NAVAL_NEED = { base: 0.02, personality: 0.07, historical: 0.06, overseas: 0.16, trade: 0.08, race: 0.12, greatPower: 0.03, cap: 0.3 } as const;

export interface NavalNeedParts { coastal: boolean; personality: number; historical: number; overseas: number; trade: number; race: number; greatPower: number; share: number }

type Cache = { tick: number; overseas: Map<string, number>; coastal: Map<string, boolean>; gpCap: Map<string, number> | null };
const caches = new WeakMap<GameState, Cache>();
function cache(st: GameState): Cache {
  let c = caches.get(st);
  if (!c || c.tick !== st.tick) { c = { tick: st.tick, overseas: new Map(), coastal: new Map(), gpCap: null }; caches.set(st, c); }
  return c;
}

/** Population share of the country living in regions it cannot reach from its capital over its own land. */
export function overseasShare(st: GameState, c: Country): number {
  const k = cache(st); const hit = k.overseas.get(c.id); if (hit !== undefined) return hit;
  const d = data(); let tot = 0, home = 0;
  const mine = new Set<string>(); for (const r of st.regions) if (r.owner === c.id) { mine.add(r.id); tot += r.pop; }
  if (!mine.size || tot <= 0) { k.overseas.set(c.id, 0); return 0; }
  const start = mine.has(c.capital) ? c.capital : [...mine][0];
  const seen = new Set<string>([start]); const queue = [start];
  while (queue.length) { const id = queue.pop()!; for (const n of d.landNeighbors[d.regionIndex.get(id)!] ?? []) if (mine.has(n) && !seen.has(n)) { seen.add(n); queue.push(n); } }
  for (const id of seen) home += st.regions[d.regionIndex.get(id)!].pop;
  const v = clamp(1 - home / tot, 0, 1); k.overseas.set(c.id, v); return v;
}

export function isCoastal(st: GameState, c: Country): boolean {
  const k = cache(st); const hit = k.coastal.get(c.id); if (hit !== undefined) return hit;
  const v = st.regions.some((r) => r.owner === c.id && r.coastal); k.coastal.set(c.id, v); return v;
}

/** Value of the market's imports + exports (world prices) relative to its members' monthly GDP, 0..1. */
export function seaTradeDependence(st: GameState, c: Country, market: string): number {
  const s = st.marketStats?.[market]; if (!s) return 0;
  let v = 0; for (const [g, x] of Object.entries(s)) v += ((x.imports ?? 0) + (x.exports ?? 0)) * ((st.worldPrices as Record<string, number>)[g] ?? 1);
  let gdp = 0; for (const m of Object.values(st.countries)) if (m.alive && marketOf(st, m) === market) gdp += m.gdp;
  if (gdp <= 0) gdp = c.gdp;
  return gdp > 0 && Number.isFinite(v) ? clamp(v / (gdp / 12), 0, 1) : 0;
}

/**
 * Naval race pressure (0..1): from each rival (st.rivalries) whose navy is larger (half, up to full with sea interests); and, for a great power, from
 * the largest other great-power navy scaled by the country's own sea interests (overseas + 2 x trade, capped at 1), so a
 * continental power with little at sea does not race the leading navy.
 */
export function navalRace(st: GameState, c: Country, gps: string[], seaInterest: number): number {
  const k = cache(st);
  if (!k.gpCap) k.gpCap = new Map(gps.map((id) => [id, navyCapital(st.countries[id], st.date.y)]));
  const own = Math.max(navyCapital(c, st.date.y), 1);
  let race = 0;
  if (gps.includes(c.id)) { let other = 0; for (const [id, v] of k.gpCap) if (id !== c.id && v > other) other = v; race = clamp(other / own - 1, 0, 1) * clamp(seaInterest, 0, 1); }
  for (const key of st.rivalries) {
    const [a, b] = key.split('|'); const r = a === c.id ? b : b === c.id ? a : null; if (!r) continue;
    const rc = st.countries[r]; if (rc?.alive) race = Math.max(race, clamp(navyCapital(rc, st.date.y) / own - 1, 0, 1) * (0.5 + 0.5 * clamp(seaInterest, 0, 1)));
  }
  return race;
}

export function navalNeed(st: GameState, c: Country, market: string, historicalNaval: number, gps: string[]): NavalNeedParts {
  const coastal = !c.decentralized && isCoastal(st, c);
  const p = { coastal, personality: clamp(c.personality.naval, 0, 1), historical: clamp(historicalNaval, 0, 1), overseas: 0, trade: 0, race: 0, greatPower: gps.includes(c.id) ? 1 : 0, share: 0 };
  if (!coastal) return p;
  p.overseas = overseasShare(st, c); p.trade = seaTradeDependence(st, c, market); p.race = navalRace(st, c, gps, p.overseas + 2 * p.trade);
  const W = NAVAL_NEED;
  p.share = clamp(W.base + W.personality * p.personality + W.historical * p.historical + W.overseas * p.overseas + W.trade * p.trade + W.race * p.race + W.greatPower * p.greatPower, 0, W.cap);
  return p;
}
