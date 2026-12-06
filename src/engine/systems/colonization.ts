// COLONY-01: peaceful colonisation (V3 reference: a country with a colonial-affairs law establishes colonies in the
// lands of decentralised peoples; colonial growth turns them into incorporated territory over the years; the
// natives may resist). Original rules and numbers. Deterministic: no draws from the simulation RNG.
import { data } from '../data/db';
import { clamp, log, addRel } from '../core';
import type { Country, GameState } from '../types';
import { techEffect } from './economy';
import { transferRegion } from '../world';
import { hash } from './commanders';
import { declareWar } from './diplomacy';

export interface Colony { region: string; progress: number; start: number; /** COLONY-02: resistance has been met (once). */ rose?: true; /** COLONY-02: the uprising war and its start. */ uprising?: { war: string; since: number } }
/** COLONY-02: a native uprising breaks out in 1 of `uprisingOdds` colonies when resistance begins (hash-gated). */
export const UPRISING = { odds: 3 } as const;

/** Design parameters: base years to complete, institution and technology bonuses, tropical penalty, resistance. */
export const COLONY = { baseMonths: 72, instBonus: 0.12, techBonus: 0.5, tropical: 0.4, resistance: 0.15, resistAt: 0.5 } as const;

export const colonialLawAllows = (c: Country) => !!c.laws.colonization && c.laws.colonization !== 'no_colonial_affairs';
/** How many colonies a country can grow at once: one, plus one per two levels of colonial-affairs investment. */
export const colonySlots = (c: Country) => (colonialLawAllows(c) ? 1 + Math.floor((c.institutions?.colonial_affairs ?? 0) / 2) : 0);

/** Why `c` cannot colonise `regionId` now (null when it can). */
export function colonizeBlock(st: GameState, c: Country, regionId: string): string | null {
  if (!c.alive || c.decentralized) return 'Not a state';
  if (!colonialLawAllows(c)) return 'Needs a colonial-affairs law';
  const d = data(); const i = d.regionIndex.get(regionId); if (i === undefined) return 'Unknown region';
  const r = st.regions[i]; const o = st.countries[r.owner];
  if (!o?.decentralized) return 'Only lands of peoples without a state can be colonised';
  if (r.controller !== r.owner) return 'Contested';
  if (st.wars.some((w) => (w.attackers.members.includes(c.id) || w.defenders.members.includes(c.id)) && (w.attackers.members.includes(r.owner) || w.defenders.members.includes(r.owner)))) return 'At war with its people';
  if (Object.values(st.countries).some((x) => x.colonies?.some((k) => k.region === regionId))) return 'Already being colonised';
  const near = d.landNeighbors[i].some((n) => st.regions[d.regionIndex.get(n)!].owner === c.id) || (r.coastal && c.navy.strength >= 2);
  if (!near) return 'Out of reach (needs a border or a navy for a coastal region)';
  if ((c.colonies?.length ?? 0) >= colonySlots(c)) return 'No free colony slot';
  return null;
}
export function establishColony(st: GameState, c: Country, regionId: string): string | null {
  const why = colonizeBlock(st, c, regionId); if (why) return why;
  (c.colonies ??= []).push({ region: regionId, progress: 0, start: st.tick });
  return null;
}
export function abandonColony(c: Country, regionId: string): void {
  if (!c.colonies) return; c.colonies = c.colonies.filter((k) => k.region !== regionId); if (!c.colonies.length) delete c.colonies;
}

/** Monthly growth of a colony (share of completion). */
export function colonyGrowth(st: GameState, c: Country, regionId: string): number {
  const r = st.regions[data().regionIndex.get(regionId)!];
  const tropical = (r.terrain === 'ju' || r.terrain === 'sa') && !c.techs.includes('quinine_prophylaxis') ? COLONY.tropical : 1;
  const resettle = c.laws.colonization === 'colonial_resettlement' ? 1.15 : 1;
  return (1 / COLONY.baseMonths) * (1 + COLONY.instBonus * (c.institutions?.colonial_affairs ?? 0)) * (1 + COLONY.techBonus * techEffect(c, 'colonial_advantage')) * tropical * resettle;
}

/** AI (Sandbox only, so Historical Mode keeps its calibrated colonial history): pick the reachable land nearest home. */
function aiColonize(st: GameState, c: Country): void {
  if (st.mode !== 'sandbox' || c.id === st.player || (c.colonies?.length ?? 0) >= colonySlots(c)) return;
  if ((hash(`${c.id}|col|${st.tick}`) % 12) !== 0) return; // considers it about once a year
  const cand = st.regions.filter((r) => st.countries[r.owner]?.decentralized && !colonizeBlock(st, c, r.id)).sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id));
  if (cand[0]) establishColony(st, c, cand[0].id);
}

export function colonizationMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive) { delete c.colonies; continue; }
    aiColonize(st, c);
    if (!c.colonies) continue;
    for (const k of [...c.colonies]) {
      const i = data().regionIndex.get(k.region); const r = i === undefined ? undefined : st.regions[i];
      if (!r || !st.countries[r.owner]?.decentralized || !colonialLawAllows(c)) { abandonColony(c, k.region); continue; }
      // COLONY-02: while the natives are in arms the colony does not grow; their victory ends it, a colonial victory
      // annexes the region through the war goal, a white peace lets the colony go on
      if (k.uprising) {
        if (st.wars.some((w) => w.id === k.uprising!.war)) continue;
        const lost = c.lastWarLost !== null && c.lastWarLost >= k.uprising.since;
        delete k.uprising;
        if (lost) { abandonColony(c, k.region); log(st, { type: 'war', text: `${c.name}'s colony in ${data().region.get(k.region)?.name ?? k.region} is abandoned after the native uprising.`, textVi: `${c.nameVi} bỏ thuộc địa ${data().region.get(k.region)?.name ?? k.region} sau cuộc nổi dậy của người bản địa.`, actors: [c.id, r.owner] }); continue; }
      }
      if (k.progress >= COLONY.resistAt && !k.rose) {
        k.rose = true;
        if (hash(`${k.region}|uprising|${c.id}`) % UPRISING.odds === 0) {
          const w = declareWar(st, r.owner, c.id, [{ by: r.owner, type: 'humiliate', target: c.id }, { by: c.id, type: 'colonize', target: r.owner, regions: [k.region] }], `${st.countries[r.owner].name} native uprising`, 'colonial');
          if (w) { k.uprising = { war: w.id, since: st.tick }; log(st, { type: 'war', text: `The natives of ${data().region.get(k.region)?.name ?? k.region} rise against ${c.name}'s colonists.`, textVi: `Người bản địa ở ${data().region.get(k.region)?.name ?? k.region} nổi dậy chống thực dân ${c.nameVi}.`, actors: [r.owner, c.id] }); continue; }
        }
      }
      let g = colonyGrowth(st, c, k.region);
      // native resistance past the halfway mark: growth slows, relations sour (deterministic)
      if (k.progress >= COLONY.resistAt) { g *= 1 - COLONY.resistance; if (hash(`${k.region}|res|${st.tick}`) % 24 === 0) addRel(st, c.id, r.owner, -5); }
      k.progress = clamp(Math.round((k.progress + g) * 1e6) / 1e6, 0, 1);
      if (k.progress >= 1) {
        abandonColony(c, k.region);
        transferRegion(st, k.region, c.id, 'colonization');
        log(st, { type: 'state', text: `${c.name} incorporates the colony of ${data().region.get(k.region)?.name ?? k.region}.`, textVi: `${c.nameVi} sáp nhập thuộc địa ${data().region.get(k.region)?.name ?? k.region}.`, actors: [c.id] });
      }
    }
  }
}
