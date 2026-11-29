// TRADE-01: trade routes (V3 reference: a market opens a route with another market for one good; the route needs
// convoys and bureaucracy and moves more of that good than tariffs would otherwise allow; original rules and numbers).
//
// The engine clears trade through a pooled world market where each market trades a share of its surplus/deficit set
// by its openness for the good (economy.ts: goodOpenness, tradeShare). A route raises that openness for its good in
// BOTH markets by `openPerLevel` per level, scaled by convoy efficiency, so it matters most for protectionist,
// isolationist-adjacent or inland markets (free-trade coastal markets already trade fully). `dir` says which side
// buys; it is checked when the route is opened and shown in the UI, the openness effect is symmetric.
//
// Convoys: each level needs `shipsPerLevel` ships. Capacity = navy ships + `portCapacity` per port level. Lost ships
// (NAVY-01 engagements) lower capacity, and routes above capacity work at capacity / need. Each route takes
// `authority`. Routes close at war with the partner market, under isolationism, or when either market disappears.
// Player only (the AI never opens routes), so Historical Mode is unchanged for AI countries. Deterministic, no RNG.
import type { Country, GameState, Good } from '../types';
import { GOODS } from '../types';
import { TOOL_REQ } from '../unlocks';

export interface TradeRoute { good: Good; partner: string; dir: 'import' | 'export'; level: number }

export const TRADE_ROUTE = { openPerLevel: 0.06, maxLevel: 5, maxRoutes: 12, authority: 10, shipsPerLevel: 2, portCapacity: 4, maxBonus: 0.3 } as const;

type MarketOf = (c: Country) => string;

export const tradeRoutes = (c: Country): TradeRoute[] => c.tradeRoutes ?? [];
export const tradeRouteAuthority = (c: Country) => tradeRoutes(c).length * TRADE_ROUTE.authority;
export const convoysNeeded = (c: Country) => tradeRoutes(c).reduce((s, r) => s + r.level * TRADE_ROUTE.shipsPerLevel, 0);
export function convoyCapacity(st: GameState, c: Country): number {
  let ports = 0; for (const r of st.regions) if (r.owner === c.id) ports += r.buildings.port ?? 0;
  return Math.max(0, Math.floor(c.navy.strength)) + TRADE_ROUTE.portCapacity * ports;
}
/** Share of the routes' effect that convoys can carry (1 = fully supplied). */
export function convoyEfficiency(st: GameState, c: Country): number {
  const need = convoysNeeded(c); if (need <= 0) return 1 - (c.raided ?? 0);
  return Math.min(1, convoyCapacity(st, c) / need) * (1 - (c.raided ?? 0)); // FLEET-03 raids on our convoys
}

/** Leader ids of the countries trading through a market (the market id is its leader's country id). */
function members(st: GameState, market: string, marketOf: MarketOf): string[] {
  return Object.values(st.countries).filter((x) => x.alive && marketOf(x) === market).map((x) => x.id);
}
function marketsAtWar(st: GameState, a: string[], b: string[]): boolean {
  for (const w of st.wars) {
    const A = w.attackers.members, D = w.defenders.members;
    if ((a.some((x) => A.includes(x)) && b.some((x) => D.includes(x))) || (a.some((x) => D.includes(x)) && b.some((x) => A.includes(x)))) return true;
  }
  return false;
}

/** Why the country may not open this route now, or null. */
export function routeBlock(st: GameState, c: Country, good: string, partner: string, dir: string, marketOf: MarketOf, authorityFree: number, unlocked: boolean): string | null {
  if (!(GOODS as readonly string[]).includes(good)) return 'Unknown good';
  if (dir !== 'import' && dir !== 'export') return 'Invalid direction';
  if (!unlocked) return TOOL_REQ.trade_route.vi;
  const mine = marketOf(c);
  if (partner === mine) return 'Cùng một thị trường';
  const pm = members(st, partner, marketOf); if (!pm.length) return 'Thị trường đối tác không còn';
  if (tradeRoutes(c).some((r) => r.good === good && r.partner === partner)) return 'Đã có tuyến này';
  if (tradeRoutes(c).length >= TRADE_ROUTE.maxRoutes) return `Tối đa ${TRADE_ROUTE.maxRoutes} tuyến`;
  if (authorityFree < TRADE_ROUTE.authority) return 'Không đủ thẩm quyền';
  if (marketsAtWar(st, members(st, mine, marketOf), pm)) return 'Đang chiến tranh với thị trường này';
  const seller = dir === 'import' ? st.marketStats?.[partner]?.[good as Good] : st.marketStats?.[mine]?.[good as Good];
  if (!seller || !(seller.supply > seller.demand)) return dir === 'import' ? 'Đối tác không dư mặt hàng này' : 'Ta không dư mặt hàng này';
  return null;
}

export function openRoute(st: GameState, c: Country, good: string, partner: string, dir: string, marketOf: MarketOf, authorityFree: number, unlocked: boolean): string | null {
  const why = routeBlock(st, c, good, partner, dir, marketOf, authorityFree, unlocked); if (why) return why;
  c.tradeRoutes = [...tradeRoutes(c), { good: good as Good, partner, dir: dir as 'import' | 'export', level: 1 }]
    .sort((a, b) => a.good.localeCompare(b.good) || a.partner.localeCompare(b.partner));
  return null;
}
export function setRouteLevel(c: Country, good: string, partner: string, level: number): string | null {
  const r = tradeRoutes(c).find((x) => x.good === good && x.partner === partner); if (!r) return 'No such route';
  if (!Number.isInteger(level) || level < 1 || level > TRADE_ROUTE.maxLevel) return 'Invalid level';
  r.level = level; return null;
}
export function closeRoute(c: Country, good: string, partner: string): boolean {
  const rs = tradeRoutes(c); const left = rs.filter((x) => !(x.good === good && x.partner === partner));
  if (left.length === rs.length) return false;
  if (left.length) c.tradeRoutes = left; else delete c.tradeRoutes;
  return true;
}

/** Monthly: drop routes that can no longer run (dead owner, isolationism, partner gone, war, bad record). */
export function tradeRoutesMonth(st: GameState, marketOf: MarketOf): void {
  for (const c of Object.values(st.countries)) {
    if (!c.tradeRoutes) continue;
    if (!c.alive || c.laws.trade === 'isolationism') { delete c.tradeRoutes; continue; }
    const mine = members(st, marketOf(c), marketOf);
    c.tradeRoutes = c.tradeRoutes.filter((r) => (GOODS as readonly string[]).includes(r.good) && Number.isInteger(r.level) && r.level >= 1 && r.level <= TRADE_ROUTE.maxLevel
      && r.partner !== marketOf(c) && (() => { const pm = members(st, r.partner, marketOf); return pm.length > 0 && !marketsAtWar(st, mine, pm); })());
    if (!c.tradeRoutes.length) delete c.tradeRoutes;
  }
}

/** Openness bonus per market and good from all routes (both ends), capped. Empty when nobody has a route. */
export function routeOpenBonus(st: GameState, marketOf: MarketOf): Map<string, Partial<Record<Good, number>>> {
  const out = new Map<string, Partial<Record<Good, number>>>();
  const add = (mk: string, g: Good, v: number) => { const m = out.get(mk) ?? {}; m[g] = Math.min(TRADE_ROUTE.maxBonus, (m[g] ?? 0) + v); out.set(mk, m); };
  for (const c of Object.values(st.countries)) {
    if (!c.alive || !c.tradeRoutes?.length) continue;
    const eff = convoyEfficiency(st, c); const mk = marketOf(c);
    for (const r of c.tradeRoutes) { const v = r.level * TRADE_ROUTE.openPerLevel * eff; add(mk, r.good, v); add(r.partner, r.good, v); }
  }
  return out;
}
