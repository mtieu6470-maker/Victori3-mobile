// FOREIGN-INV-01: foreign investment (V3 1.5 reference: investors build in countries that grant them investment
// rights and draw dividends from them; original rules and numbers).
//
// A pact article `investment_rights` from HOST to INVESTOR lets the investor's private investors fund buildings in
// the host. The investor's private pool pays the project (ConstructionProject.investor); the building belongs to the
// host's economy (its output, jobs and GDP are the host's), and the investor holds a foreign asset of the project's
// cost that pays `yield` a year, moved from the host's private savings to the investor's (money conserved). An asset
// is lost when its region changes owner, or the two countries go to war (expropriation). Sandbox, and any deal the
// player is part of; Historical Mode AI does not invest abroad, so its calibrated growth is unchanged.
import { log } from '../core';
import type { Building, Country, GameState } from '../types';
import { regionsOf } from '../cache';
import { buildCost, buildingReturn, canBuild, committedConstructionFunds, enqueueConstruction } from './economy';

export interface ForeignAsset { investor: string; host: string; region: string; building: Building; value: number; since: number }

/** Design parameters: yearly yield; better-than-home margin and minimum return to invest abroad; queue cap. */
export const FOREIGN = { yield: 0.06, margin: 1.2, minReturn: 0.1, maxQueued: 2, period: 3 } as const;
// Railways are left out: their return is a planning heuristic, not a comparable yield.
const BUILDINGS: Building[] = ['textile_mill', 'ironworks', 'tool_works', 'mine', 'plantation', 'logging', 'luxury_workshop'];

/** Countries that grant `investor` investment rights now. */
export function investmentHosts(st: GameState, investor: string): string[] {
  const out = new Set<string>();
  for (const p of st.pacts ?? []) if (p.until > st.tick) for (const ar of p.articles) if (ar.type === 'investment_rights' && ar.to === investor && st.countries[ar.from]?.alive) out.add(ar.from);
  return [...out].sort();
}
const bites = (st: GameState, a: string, b: string) => st.mode === 'sandbox' || a === st.player || b === st.player;
const queued = (st: GameState, investor: string) => (st.constructionProjects ?? []).filter((p) => p.investor === investor).length;
const atWar = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.attackers.members.includes(b) && w.defenders.members.includes(a)));

export const assetsOf = (st: GameState, id: string) => (st.foreignAssets ?? []).filter((a) => a.investor === id || a.host === id);

/** The investor's private investors look abroad (staggered); at most one project a review. */
export function foreignInvestment(st: GameState, inv: Country): void {
  if (!inv.alive || (st.tick + inv.id.length) % FOREIGN.period !== 0 || queued(st, inv.id) >= FOREIGN.maxQueued) return;
  const hosts = investmentHosts(st, inv.id).filter((h) => bites(st, inv.id, h) && !atWar(st, inv.id, h)); if (!hosts.length) return;
  const spare = inv.privatePool - committedConstructionFunds(st, inv.id, 'private'); if (spare <= 0) return;
  let home = 0; for (const r of regionsOf(st, inv.id)) for (const b of BUILDINGS) if (canBuild(st, inv, r, b)) home = Math.max(home, buildingReturn(st, inv, r, b));
  let best: { host: Country; r: string; b: Building; v: number } | null = null;
  for (const h of hosts) { const host = st.countries[h];
    for (const r of regionsOf(st, h)) for (const b of BUILDINGS) {
      if (!canBuild(st, host, r, b)) continue; const v = buildingReturn(st, host, r, b);
      if (v >= FOREIGN.minReturn && v > home * FOREIGN.margin && (!best || v > best.v)) best = { host, r: r.id, b, v };
    } }
  if (!best || spare < buildCost(best.host, best.b, st)) return;
  const region = st.regions.find((x) => x.id === best!.r)!;
  const p = enqueueConstruction(st, best.host, region, best.b, 'private'); if (!p) return;
  p.investor = inv.id;
  if (inv.id === st.player || best.host.id === st.player) log(st, { type: 'economy', text: `${inv.name} invests in a ${best.b} in ${best.host.name}.`, textVi: `${inv.nameVi} đầu tư xây ${best.b} tại ${best.host.nameVi}.`, actors: [inv.id, best.host.id] });
}

/** Monthly: dividends from host to investor; expropriation on war or a change of owner. */
export function foreignAssetsMonth(st: GameState): void {
  if (!st.foreignAssets?.length) return;
  st.foreignAssets = st.foreignAssets.filter((a) => {
    const host = st.countries[a.host], inv = st.countries[a.investor]; const r = st.regions.find((x) => x.id === a.region);
    if (!host?.alive || !inv?.alive || !r || r.owner !== a.host || atWar(st, a.investor, a.host)) {
      if (inv?.alive && (a.investor === st.player || a.host === st.player)) log(st, { type: 'economy', text: `${inv.name} loses its ${a.building} in ${a.region}.`, textVi: `${inv.nameVi} mất ${a.building} đầu tư tại ${a.region}.`, actors: [a.investor, a.host] });
      return false;
    }
    const pay = Math.min(Math.max(0, host.privatePool), (a.value * FOREIGN.yield) / 12);
    host.privatePool -= pay; inv.privatePool += pay;
    return true;
  });
  if (!st.foreignAssets.length) delete st.foreignAssets;
}
