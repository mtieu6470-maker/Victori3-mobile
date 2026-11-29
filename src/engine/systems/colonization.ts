// COLONY-01: establishing colonies peacefully (V3 reference: a country with colonial laws sends settlers into an
// unincorporated, decentralized state next to its territory or reachable by sea; the colony grows over years and
// costs money and authority; original rules and numbers). Player only: the AI keeps colonising through colonial
// wars (ai.ts), so Historical Mode is unchanged. Deterministic, no random draws.
import { toolOk } from '../unlocks';
import type { Country, GameState } from '../types';
import { data } from '../data/db';
import { log } from '../core';
import { transferRegion } from '../world';

export interface ColonyProject { region: string; start: number; until: number }

/** Design parameters: at most `max` projects; months by terrain (jungle and desert slower); monthly cost as a share
 * of income; authority held per project; maximum sea distance (km) for an overseas colony. */
export const COLONY = { max: 2, baseMonths: 18, slowTerrain: { ju: 1.6, de: 1.4, mo: 1.3, tu: 1.4 } as Record<string, number>, costShare: 0.02, authority: 40, seaKm: 2500 } as const;

const laws = (c: Country) => (c.laws as Record<string, string>).colonization;
export const canColonise = (c: Country) => laws(c) === 'colonial_exploitation' || laws(c) === 'colonial_resettlement';

/** Regions a country can colonise now: owned by a decentralized polity, adjacent by land to its territory, or
 * within reach by sea from one of its coastal regions. */
export function colonyTargets(st: GameState, c: Country): string[] {
  if (!canColonise(c)) return [];
  const d = data(); const out = new Set<string>(); const busy = new Set((c.colonyProjects ?? []).map((p) => p.region));
  for (let i = 0; i < st.regions.length; i++) {
    const r = st.regions[i]; if (r.owner !== c.id) continue;
    for (const n of d.landNeighbors[i]) { const o = st.regions[d.regionIndex.get(n)!]; if (st.countries[o.owner]?.decentralized && !busy.has(o.id)) out.add(o.id); }
    // UNLOCK-01: overseas colonies need steamships (or an event unlock)
    if (r.coastal && toolOk(st, c, 'colony_overseas')) for (const s of d.seaNeighbors[i]) { if (s.km > COLONY.seaKm) continue; const o = st.regions[d.regionIndex.get(s.r)!]; if (o && st.countries[o.owner]?.decentralized && !busy.has(o.id)) out.add(o.id); }
  }
  return [...out].sort();
}
export const colonyMonths = (st: GameState, regionId: string) => Math.round(COLONY.baseMonths * (COLONY.slowTerrain[st.regions[data().regionIndex.get(regionId) ?? 0]?.terrain] ?? 1));
export const colonyAuthority = (c: Country) => (c.colonyProjects?.length ?? 0) * COLONY.authority;
export const colonyCost = (c: Country) => (c.colonyProjects?.length ?? 0) * Math.max(0, c.income) * COLONY.costShare;

/** Player command: start a colony. */
export function startColony(st: GameState, c: Country, regionId: string, authorityFree: number): string | null {
  if (!canColonise(c)) return 'Colonial law does not allow colonies';
  if ((c.colonyProjects?.length ?? 0) >= COLONY.max) return 'Too many colonies under way';
  if (!colonyTargets(st, c).includes(regionId)) return 'Not a reachable unincorporated region';
  if (authorityFree < COLONY.authority) return 'Not enough authority';
  (c.colonyProjects ??= []).push({ region: regionId, start: st.tick, until: st.tick + colonyMonths(st, regionId) });
  log(st, { type: 'territory', text: `${c.name} begins to colonise ${regionId}.`, textVi: `${c.nameVi} bắt đầu lập thuộc địa tại ${regionId}.`, actors: [c.id] });
  return null;
}
export function abandonColony(c: Country, regionId: string): boolean {
  const n = c.colonyProjects?.length ?? 0;
  c.colonyProjects = (c.colonyProjects ?? []).filter((p) => p.region !== regionId); if (!c.colonyProjects.length) delete c.colonyProjects;
  return (c.colonyProjects?.length ?? 0) !== n;
}

/** Monthly: pay for projects; a finished colony joins the country; a project whose target is no longer an
 * unincorporated region (taken by someone else) lapses. */
export function colonizationMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.colonyProjects) continue;
    if (!c.alive) { delete c.colonyProjects; continue; }
    c.treasury = Math.max(0, c.treasury - colonyCost(c));
    for (const p of [...c.colonyProjects]) {
      const r = st.regions[data().regionIndex.get(p.region) ?? -1];
      if (!r || !st.countries[r.owner]?.decentralized) { abandonColony(c, p.region); continue; }
      if (st.tick >= p.until) {
        transferRegion(st, p.region, c.id, 'colony');
        abandonColony(c, p.region);
        log(st, { type: 'territory', text: `${c.name} incorporates the colony of ${p.region}.`, textVi: `${c.nameVi} sáp nhập thuộc địa ${p.region}.`, actors: [c.id] });
      }
    }
  }
}
