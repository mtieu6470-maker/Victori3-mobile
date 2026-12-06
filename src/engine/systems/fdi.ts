// FDI-01: foreign investment (V3 reference: a country's investors may build in another country where they hold
// investment rights; the buildings they pay for are foreign-owned and send part of their profits home as
// dividends, so a country's GNI differs from its GDP).
// Original rules and numbers:
//   - investment rights: an overlord in its subjects, a power-bloc leader in the bloc's members, and the grantee of a
//     treaty's investment-rights article (from = host, to = investor);
//   - an investor's private savings start at most one project abroad a quarter (staggered per investor; at most
//     FDI.maxProjects running), on a new
//     site or a site it already owns, where the host's own return test says the building pays; the project sits in
//     the host's private queue (it counts against the host's queue cap) and is paid from the investor's savings;
//   - each month a foreign-owned site remits FDI.payout of its levels' share of operating profit from the host's
//     private savings to the investor's (a transfer: no money is created);
//   - foreign property is lost when the region changes hands, and seized when host and investor go to war or the
//     host adopts a command economy.
// Deterministic: no draws from the simulation RNG.
import { data } from '../data/db';
import { log } from '../core';
import { S, type Building, type Country, type GameState } from '../types';
import { hash } from './commanders';
import { buildCost, buildingReturn, canBuild, constructionQueueCap, constructionQueueLength, enqueueConstruction, withInvestmentCache } from './economy';
import { regionsOf } from '../cache';

export interface ForeignSite { investor: string; host: string; levels: number }

export const FDI = {
  /** Share of the foreign levels' operating profit remitted each month. */
  payout: 0.5,
  /** Return a site abroad must offer (the host's own investors need 0.08). */
  minReturn: 0.1,
  /** Months between an investor's searches (staggered per investor). */
  period: 3,
  /** Projects abroad an investor runs at once. */
  maxProjects: 4,
  buildings: ['textile_mill', 'ironworks', 'tool_works', 'mine', 'plantation', 'logging', 'luxury_workshop', 'railway'] as Building[],
} as const;

const atWar = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.defenders.members.includes(a) && w.attackers.members.includes(b)));

/** Whether `investor` holds investment rights in `host`. */
export function hasInvestmentRights(st: GameState, host: string, investor: string): boolean {
  const h = st.countries[host], i = st.countries[investor];
  if (!h?.alive || !i?.alive || host === investor || h.decentralized || i.decentralized) return false;
  if (h.laws.economy === 'command_economy' || atWar(st, host, investor)) return false;
  if (h.overlord === investor) return true;
  if (h.bloc && h.bloc === i.bloc && st.powerBlocs?.[h.bloc]?.leader === investor) return true;
  return (st.pacts ?? []).some((p) => p.until > st.tick && p.articles.some((ar) => ar.type === 'investment_rights' && ar.from === host && ar.to === investor));
}

/** Countries in which `investor` may invest (id order). */
export const investmentHosts = (st: GameState, investor: string) => rightsMap(st).get(investor) ?? [];

/** investor → hosts, built from the three sources of rights in one pass (performance: avoids a countries² scan). */
export function rightsMap(st: GameState): Map<string, string[]> {
  const cand = new Map<string, Set<string>>();
  const add = (inv: string, host: string) => { let s = cand.get(inv); if (!s) cand.set(inv, (s = new Set())); s.add(host); };
  for (const h of Object.values(st.countries)) if (h.alive && h.overlord) add(h.overlord, h.id);
  for (const b of Object.values(st.powerBlocs ?? {})) for (const m of b.members) add(b.leader, m);
  for (const p of st.pacts ?? []) if (p.until > st.tick) for (const ar of p.articles) if (ar.type === 'investment_rights') add(ar.to, ar.from);
  const out = new Map<string, string[]>();
  for (const [inv, hosts] of cand) { const ok = [...hosts].filter((h) => hasInvestmentRights(st, h, inv)).sort(); if (ok.length) out.set(inv, ok); }
  return out;
}

/** Savings an investor has already promised to its projects abroad. */
export const foreignCommitted = (st: GameState, investor: string) =>
  (st.constructionProjects ?? []).reduce((s, p) => s + (p.investor === investor ? Math.max(0, p.totalCost - p.invested) : 0), 0);

/** Records a completed foreign-funded level (called by the construction system). */
export function addForeignLevel(st: GameState, regionId: string, b: Building, investor: string, host: string): void {
  const key = `${regionId}|${b}`;
  const s = (st.foreignSites ??= {})[key];
  if (s && s.investor === investor) s.levels += 1;
  else if (!s) st.foreignSites![key] = { investor, host, levels: 1 };
}

/** Foreign-owned levels and the remitted dividends of a country, as host (out) and as investor (in). */
export function foreignSummary(st: GameState, id: string): { ownedAbroad: number; foreignOwned: number } {
  let ownedAbroad = 0, foreignOwned = 0;
  for (const s of Object.values(st.foreignSites ?? {})) { if (s.investor === id) ownedAbroad += s.levels; if (s.host === id) foreignOwned += s.levels; }
  return { ownedAbroad, foreignOwned };
}

function seize(st: GameState, key: string, s: ForeignSite, why: 'lost' | 'seized'): void {
  delete st.foreignSites![key];
  if (why === 'seized' && (s.host === st.player || s.investor === st.player)) {
    const h = st.countries[s.host], i = st.countries[s.investor];
    log(st, { type: 'economy', text: `${h?.name ?? s.host} seizes ${i?.name ?? s.investor}'s ${key.split('|')[1]} in ${key.split('|')[0]}.`, textVi: `${h?.nameVi ?? s.host} tịch thu ${key.split('|')[1]} của ${i?.nameVi ?? s.investor} tại ${key.split('|')[0]}.`, actors: [s.host, s.investor] });
  }
}

export function fdiMonth(st: GameState): void {
  const d = data();
  // 1. upkeep of foreign property and its dividends
  for (const c of Object.values(st.countries)) { if (c.fdiIn) delete c.fdiIn; if (c.fdiOut) delete c.fdiOut; }
  for (const key of Object.keys(st.foreignSites ?? {}).sort()) {
    const s = st.foreignSites![key];
    const [regionId, b] = key.split('|');
    const r = st.regions[d.regionIndex.get(regionId) ?? -1];
    const host = st.countries[s.host], inv = st.countries[s.investor];
    if (!r || r.owner !== s.host || !host?.alive || !inv?.alive || (r.buildings[b as Building] ?? 0) <= 0) { seize(st, key, s, 'lost'); continue; }
    if (host.laws.economy === 'command_economy' || atWar(st, s.host, s.investor)) { seize(st, key, s, 'seized'); continue; }
    const total = r.buildings[b as Building];
    if (s.levels > total) s.levels = total;
    const ops = st.industry?.[key];
    const profit = ops ? ops.revenue - ops.cost : 0;
    if (profit <= 0) continue;
    const pay = Math.min(Math.max(0, host.privatePool ?? 0), profit * (s.levels / total) * FDI.payout);
    if (pay <= 0) continue;
    host.privatePool -= pay; inv.privatePool = (inv.privatePool ?? 0) + pay;
    host.fdiOut = (host.fdiOut ?? 0) + pay; inv.fdiIn = (inv.fdiIn ?? 0) + pay;
  }
  if (st.foreignSites && !Object.keys(st.foreignSites).length) delete st.foreignSites;
  // 2. projects whose investor lost its rights pass to the host's own investors
  for (const p of st.constructionProjects ?? []) if (p.investor && !hasInvestmentRights(st, p.countryId, p.investor)) delete p.investor;
  // 3. investors look abroad (staggered)
  withInvestmentCache(st, () => investAbroad(st));
}

function investAbroad(st: GameState): void {
  const rights = rightsMap(st);
  for (const inv of Object.values(st.countries)) {
    if (!inv.alive || inv.decentralized || (st.tick + hash(`${inv.id}|fdi`)) % FDI.period !== 0) continue;
    if ((st.constructionProjects ?? []).filter((p) => p.investor === inv.id).length >= FDI.maxProjects) continue;
    const hosts = rights.get(inv.id) ?? [];
    if (!hosts.length) continue;
    const free = (inv.privatePool ?? 0) - foreignCommitted(st, inv.id) - committedHome(st, inv.id);
    if (free < Math.min(...hosts.map((h) => buildCost(st.countries[h], 'logging', st)))) continue; // cannot pay even the cheapest site
    let best: { host: Country; r: (typeof st.regions)[number]; b: Building; v: number } | null = null;
    for (const hid of hosts) {
      const host = st.countries[hid];
      if (constructionQueueLength(st, hid, 'private') >= constructionQueueCap(st, host, 'private')) continue;
      for (const r of regionsOf(st, hid)) {
        if (r.controller !== hid) continue;
        for (const b of FDI.buildings) {
          const key = `${r.id}|${b}`; const fs = st.foreignSites?.[key];
          if (fs && fs.investor !== inv.id) continue;
          if (!fs && (r.buildings[b] ?? 0) > 0) continue; // a new site, or one of its own
          if (Object.values(st.companies ?? {}).some((co) => co.sites.includes(key))) continue;
          if (b === 'plantation' && host.laws.labor !== 'slavery' && r.strata[S.laborers] < 0.05) continue;
          if (!canBuild(st, host, r, b) || free < buildCost(host, b, st)) continue;
          const v = buildingReturn(st, host, r, b);
          if (v > FDI.minReturn && (!best || v > best.v)) best = { host, r, b, v };
        }
      }
    }
    if (!best) continue;
    const proj = enqueueConstruction(st, best.host, best.r, best.b, 'private');
    if (proj) {
      proj.investor = inv.id;
      if (inv.id === st.player || best.host.id === st.player) log(st, { type: 'economy', text: `${inv.name}'s investors fund a ${best.b} in ${best.r.id} (${best.host.name}).`, textVi: `Nhà đầu tư ${inv.nameVi} bỏ vốn xây ${best.b} tại ${best.r.id} (${best.host.nameVi}).`, actors: [inv.id, best.host.id] });
    }
  }
}

/** Savings an investor's home projects still need (projects paid by its own private pool). */
function committedHome(st: GameState, id: string): number {
  return (st.constructionProjects ?? []).reduce((s, p) => s + (p.countryId === id && p.funding === 'private' && !p.company && !p.investor ? Math.max(0, p.totalCost - p.invested) : 0), 0);
}
