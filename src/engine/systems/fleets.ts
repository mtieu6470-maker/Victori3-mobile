// FLEET-03: fleets and naval missions (V3 reference: a navy is split into fleets under admirals; a fleet patrols,
// blockades enemy ports, raids enemy shipping or protects its own; original rules, numbers and wording).
//
// A fleet holds a share of the navy; its ships by role follow fleet.ts fleetComposition. Missions:
//   patrol   - default, no effect beyond the navy's general strength;
//   blockade - against a country at war with us: if our blockade power outweighs its whole navy, its market openness
//              falls (Country.blockaded, read by economy.ts goodOpenness/openness), up to BLOCKADE.max;
//   raid     - against a country at war with us: submarines and cruisers cut its convoys (Country.raided lowers its
//              trade-route convoy efficiency) unless its escorting fleets outweigh the raiders;
//   escort   - our screens and cruisers protect our own shipping against raids.
// Effects are recomputed every month from the fleets (no stored history). Player only: the AI does not create fleets,
// so Historical Mode AI is unchanged. Deterministic, no RNG.
import type { Country, GameState } from '../types';
import { clamp } from '../core';
import { fleetComposition, type FleetRole } from './fleet';
import { shipClasses } from './armyComposition';
import { flagshipBonus } from './greatWave';

export type Mission = 'patrol' | 'blockade' | 'raid' | 'escort';
export interface Fleet { id: string; name: string; share: number; mission: Mission; target?: string }

export const MISSION_VI: Record<Mission, string> = { patrol: 'Tuần tra', blockade: 'Phong tỏa', raid: 'Cướp tuyến hàng', escort: 'Hộ tống' };
/** Weight of each role in each kind of power (per ship, before navy quality). */
export const ROLE_POWER: Record<'blockade' | 'raid' | 'escort' | 'defence', Partial<Record<FleetRole, number>>> = {
  blockade: { capital: 3, cruiser: 1.5, carrier: 4, screen: 0.5 },
  raid: { submarine: 2, cruiser: 1 },
  escort: { screen: 1.5, cruiser: 1, carrier: 1 },
  defence: { capital: 3, cruiser: 1.5, carrier: 4, screen: 1, submarine: 1 },
};
export const BLOCKADE = { max: 0.6, raidMax: 0.5 } as const;
export const FLEETS_MAX = 6;

export const fleets = (c: Country): Fleet[] => c.fleets ?? [];
const totalShare = (c: Country) => fleets(c).reduce((s, f) => s + Math.max(0, f.share), 0);

/** Ships by role of one fleet (its share of the navy). */
export function fleetShips(st: GameState, c: Country, f: Fleet): Partial<Record<FleetRole, number>> {
  const t = totalShare(c); if (t <= 0) return {};
  const k = Math.max(0, f.share) / t; const out: Partial<Record<FleetRole, number>> = {};
  for (const p of fleetComposition(c, st.date.y, shipClasses(c))) out[p.role] = p.ships * k;
  return out;
}
const power = (ships: Partial<Record<FleetRole, number>>, kind: keyof typeof ROLE_POWER, quality: number) =>
  Object.entries(ships).reduce((s, [r, n]) => s + (n ?? 0) * (ROLE_POWER[kind][r as FleetRole] ?? 0), 0) * quality;

export function fleetPower(st: GameState, c: Country, f: Fleet, kind: keyof typeof ROLE_POWER): number { return power(fleetShips(st, c, f), kind, c.navy.quality) * flagshipBonus(st, c, f.id); } // WAVE-01 flagship
/** The whole navy's defensive power (every ship, fleets or not). */
export function navyDefence(st: GameState, c: Country): number {
  const all: Partial<Record<FleetRole, number>> = {};
  for (const p of fleetComposition(c, st.date.y, shipClasses(c))) all[p.role] = p.ships;
  return power(all, 'defence', c.navy.quality);
}

const atWarWith = (st: GameState, a: string, b: string) => st.wars.some((w) => (w.attackers.members.includes(a) && w.defenders.members.includes(b)) || (w.defenders.members.includes(a) && w.attackers.members.includes(b)));

/** Pressure of `mine` against `theirs`: 0 below parity, rising to `max` at three times the opposing power. */
const pressure = (mine: number, theirs: number, max: number) => clamp((mine / Math.max(theirs, 1e-9) - 1) / 2, 0, 1) * max;

/** Monthly: drop invalid fleets and missions, then set Country.blockaded / Country.raided from active missions. */
export function fleetsMonth(st: GameState): void {
  const blockade = new Map<string, number>(), raid = new Map<string, number>(), escort = new Map<string, number>();
  for (const c of Object.values(st.countries)) {
    if (!c.fleets) continue;
    if (!c.alive) { delete c.fleets; continue; }
    for (const f of c.fleets) {
      if ((f.mission === 'blockade' || f.mission === 'raid') && (!f.target || !st.countries[f.target]?.alive || !atWarWith(st, c.id, f.target))) { f.mission = 'patrol'; delete f.target; }
      if (f.mission === 'blockade') blockade.set(f.target!, (blockade.get(f.target!) ?? 0) + fleetPower(st, c, f, 'blockade'));
      if (f.mission === 'raid') raid.set(f.target!, (raid.get(f.target!) ?? 0) + fleetPower(st, c, f, 'raid'));
      if (f.mission === 'escort') escort.set(c.id, (escort.get(c.id) ?? 0) + fleetPower(st, c, f, 'escort'));
    }
  }
  for (const c of Object.values(st.countries)) { delete c.blockaded; delete c.raided; }
  for (const [id, p] of blockade) { const t = st.countries[id]; const v = pressure(p, navyDefence(st, t), BLOCKADE.max); if (v > 0) t.blockaded = v; }
  for (const [id, p] of raid) { const t = st.countries[id]; const v = pressure(p, escort.get(id) ?? 0, BLOCKADE.raidMax); if (v > 0) t.raided = v; }
}

/** Player commands. */
export function createFleet(c: Country, name: string): string | null {
  if (fleets(c).length >= FLEETS_MAX) return `Tối đa ${FLEETS_MAX} hạm đội`;
  c.fleetSeq = (c.fleetSeq ?? 0) + 1;
  (c.fleets ??= []).push({ id: `${c.id}_n${c.fleetSeq}`, name: name.trim().slice(0, 40) || `Hạm đội ${c.fleetSeq}`, share: 1, mission: 'patrol' });
  return null;
}
export function updateFleet(st: GameState, c: Country, id: string, patch: { share?: number; mission?: string; target?: string | null; name?: string }): string | null {
  const f = fleets(c).find((x) => x.id === id); if (!f) return 'No such fleet';
  if (patch.share !== undefined) { if (!Number.isFinite(patch.share) || patch.share < 0 || patch.share > 10) return 'Invalid share'; f.share = patch.share; }
  if (patch.name !== undefined) f.name = patch.name.trim().slice(0, 40) || f.name;
  if (patch.mission !== undefined) {
    if (!(patch.mission in MISSION_VI)) return 'Unknown mission';
    const m = patch.mission as Mission;
    if (m === 'blockade' || m === 'raid') {
      const t = patch.target ?? f.target; if (!t || !st.countries[t]?.alive) return 'Cần chọn nước mục tiêu';
      if (!atWarWith(st, c.id, t)) return 'Chỉ với nước đang chiến tranh';
      f.target = t;
    } else delete f.target;
    f.mission = m;
  }
  return null;
}
export function deleteFleet(c: Country, id: string): boolean {
  const n = fleets(c).length; c.fleets = fleets(c).filter((f) => f.id !== id);
  if (!c.fleets.length) delete c.fleets;
  return fleets(c).length !== n;
}
