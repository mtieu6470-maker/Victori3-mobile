// FORM-01: army formations with commanders (V3 reference: the army is organised in formations, each stationed at
// a headquarters and led by commanders whose rank sets how many battalions they can command; original rules,
// limits and numbers). Player only: without formations (every AI country, and a player who has not set them up)
// the army fights exactly as before, so Historical Mode and seeded campaigns are unchanged. Deterministic, no RNG.
import type { Country, GameState } from '../types';
import { GENERALS, generalFactor, type General } from './commanders';
import { data } from '../data/db';
import { ARMS, BATTALION, DOCTRINES, doctrineMix, fieldedUnit, mixFactors, type Arm } from './armyComposition';

export interface Formation { id: string; name: string; hq: string; share: number; generals?: string[]; /** FORM-02: enemy country of the front it holds (absent = reserve for every front). */ front?: string; /** FORM-04: tick until which it marches to a new headquarters (does not fight). */ transitUntil?: number; /** MIL-05: its own doctrine (arm mix of its battalions; absent = the country's). */ doctrine?: string; /** MIL-05b: target battalions per arm set by the player (V3 recruitment); when present it replaces share and doctrine. */ battalions?: Partial<Record<Arm, number>> }

/** Design parameters: soldiers a general can command by rank, maximum formations, effectiveness without a
 * commander, the floor of the over-limit penalty, and the staff bonus per additional commander (capped). */
export const FORMATION = { commandLimit: [0, 100000, 180000, 300000] as const, max: 8, noCommander: 0.85, overLimitFloor: 0.7, staffBonus: 0.02, staffMax: 5, unmanned: 0.5, frontShareExp: 0.5 } as const;

/** MIL-05b: a formation's weight — its target battalions when set, else its share. */
export const fshare = (f: Formation) => (f.battalions ? ARMS.reduce((s, a) => s + Math.max(0, f.battalions![a] ?? 0), 0) : Math.max(0, f.share));
const total = (c: Country) => (c.formations ?? []).reduce((s, f) => s + fshare(f), 0);
/** Soldiers in a formation (its share of the army). */
export const formationManpower = (c: Country, f: Formation) => { const t = total(c); return t > 0 ? c.army.manpower * fshare(f) / t : 0; };
/** The formation's commanders (in assignment order). */
export const formationGenerals = (c: Country, f: Formation): General[] => (f.generals ?? []).map((id) => c.generals?.find((g) => g.id === id)).filter((g): g is General => !!g);
/** Soldiers the formation's commanders can lead together. */
export const formationLimit = (c: Country, f: Formation) => formationGenerals(c, f).reduce((s, g) => s + (FORMATION.commandLimit[g.rank] ?? FORMATION.commandLimit[1]), 0);

/** Effectiveness of one formation: its commander's skill (attack + defence averaged), reduced when it holds more
 * soldiers than the commander's limit; a formation without a commander fights worse. */
export function formationEffect(c: Country, f: Formation, side?: 'off' | 'def'): number {
  // MIL-05: a formation with its own doctrine attacks or defends better or worse than the country's mix
  const own = formationMix(f);
  const mix = side && own ? mixFactors(c, own)[side] : 1;
  return mix * commandEffect(c, f);
}
function commandEffect(c: Country, f: Formation): number {
  const gs = formationGenerals(c, f); if (!gs.length) return FORMATION.noCommander;
  // the best commander leads; the others add command capacity (V3: several commanders per formation)
  const lead = [...gs].sort((a, b) => generalFactor(b, true) + generalFactor(b, false) - generalFactor(a, true) - generalFactor(a, false))[0];
  const staff = 1 + FORMATION.staffBonus * Math.min(FORMATION.staffMax, gs.length - 1); // other commanders as staff
  const skill = (generalFactor(lead, true) + generalFactor(lead, false)) / 2 * staff;
  const n = formationManpower(c, f); const lim = formationLimit(c, f);
  return skill * (n > lim ? Math.max(FORMATION.overLimitFloor, lim / n) : 1);
}

/**
 * The army's battle multiplier from its formations (manpower-weighted), relative to the single best general who
 * leads without formations — so organising well (enough commanders, none overloaded) pays, overloading costs.
 * 1 when the country has no formations.
 */
export function formationFactor(c: Country | undefined, enemy?: string, side?: 'off' | 'def'): number {
  if (!c?.formations?.length || c.army.manpower <= 0) return 1;
  const t = total(c); if (t <= 0) return 1;
  const best = [...(c.generals ?? [])].sort((a, b) => generalFactor(b, true) - generalFactor(a, true))[0];
  const base = best ? (generalFactor(best, true) + generalFactor(best, false)) / 2 : 0.95;
  // FORM-02: on a front, only the formations holding it and the reserve fight; fewer troops fight weaker
  // FORM-04: a formation on the march (transitUntil set until it arrives, cleared monthly) does not fight
  const fighting = (enemy === undefined ? c.formations : c.formations.filter((f) => !f.front || f.front === enemy)).filter((f) => f.transitUntil === undefined);
  const ft = fighting.reduce((s, f) => s + fshare(f), 0);
  if (ft <= 0) return FORMATION.unmanned;
  const w = fighting.reduce((s, f) => s + formationEffect(c, f, side) * fshare(f), 0) / ft;
  return (w / base) * Math.pow(ft / t, FORMATION.frontShareExp);
}

/** Player commands. */
export function createFormation(st: GameState, c: Country, name: string, hq: string): string | null {
  if ((c.formations?.length ?? 0) >= FORMATION.max) return 'Too many formations';
  const r = st.regions.find((x) => x.id === hq); if (!r || r.owner !== c.id) return 'Headquarters must be a region of this country';
  c.formationSeq = (c.formationSeq ?? 0) + 1;
  (c.formations ??= []).push({ id: `${c.id}_f${c.formationSeq}`, name: name.trim().slice(0, 40) || `Quân đoàn ${c.formationSeq}`, hq, share: 1, ...(c.formations?.some((f) => f.battalions) ? { battalions: {} } : {}) }); // MIL-05b
  return null;
}
export function updateFormation(c: Country, id: string, patch: { share?: number; addGeneral?: string; removeGeneral?: string; name?: string; front?: string | null; doctrine?: string | null }): string | null {
  const f = c.formations?.find((x) => x.id === id); if (!f) return 'No such formation';
  if (patch.doctrine !== undefined) { if (patch.doctrine === null) delete f.doctrine; else if (!DOCTRINES[patch.doctrine]) return 'Unknown doctrine'; else f.doctrine = patch.doctrine; } // MIL-05
  if (patch.share !== undefined) { if (!Number.isFinite(patch.share) || patch.share < 0 || patch.share > 10) return 'Invalid share'; f.share = patch.share; }
  if (patch.addGeneral !== undefined) {
    if (!c.generals?.some((g) => g.id === patch.addGeneral)) return 'No such general';
    for (const o of c.formations!) { o.generals = (o.generals ?? []).filter((x) => x !== patch.addGeneral); if (!o.generals.length) delete o.generals; } // a general serves in one formation
    (f.generals ??= []).push(patch.addGeneral);
  }
  if (patch.removeGeneral !== undefined) { f.generals = (f.generals ?? []).filter((x) => x !== patch.removeGeneral); if (!f.generals.length) delete f.generals; }
  if (patch.front !== undefined) { if (patch.front === null) delete f.front; else f.front = patch.front; }
  if (patch.name !== undefined) f.name = patch.name.trim().slice(0, 40) || f.name;
  return null;
}
export function deleteFormation(c: Country, id: string): boolean {
  const n = c.formations?.length ?? 0; c.formations = (c.formations ?? []).filter((f) => f.id !== id);
  if (!c.formations.length) delete c.formations;
  syncTarget(c); // MIL-05b
  return (c.formations?.length ?? 0) !== n;
}

/** Monthly: commanders who retired or died leave their formation; formations whose headquarters was lost move
 * to the capital. */
export function formationsMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.formations) continue;
    if (!c.alive) { delete c.formations; continue; }
    for (const f of c.formations) {
      if (f.generals) { f.generals = f.generals.filter((id) => c.generals?.some((g) => g.id === id)); if (!f.generals.length) delete f.generals; }
      if (st.regions.find((r) => r.id === f.hq)?.owner !== c.id) f.hq = c.capital;
      if (f.transitUntil !== undefined && st.tick >= f.transitUntil) delete f.transitUntil; // FORM-04 arrived
      // a front ends with the war against that country: the formation returns to the reserve
      if (f.front && !st.wars.some((w) => (w.attackers.members.includes(c.id) && w.defenders.members.includes(f.front!)) || (w.defenders.members.includes(c.id) && w.attackers.members.includes(f.front!)))) delete f.front;
    }
  }
}
void GENERALS;

/** FORM-04: months a formation needs to march between two regions: one month per three land steps (1–6); four
 * months when there is no land route (shipped by sea). Breadth-first search over the map's land adjacency. */
export function marchMonths(from: string, to: string): number {
  if (from === to) return 0;
  const d = data(); const start = d.regionIndex.get(from), goal = d.regionIndex.get(to);
  if (start === undefined || goal === undefined) return 4;
  const seen = new Map<number, number>([[start, 0]]); let frontier = [start];
  while (frontier.length) {
    const next: number[] = [];
    for (const i of frontier) for (const n of d.landNeighbors[i]) {
      const j = d.regionIndex.get(n); if (j === undefined || seen.has(j)) continue;
      const k = seen.get(i)! + 1; if (j === goal) return Math.max(1, Math.min(6, Math.ceil(k / 3)));
      if (k < 18) { seen.set(j, k); next.push(j); }
    }
    frontier = next;
  }
  return 4;
}
/** Player command: move a formation's headquarters to another own region; it marches and does not fight until it arrives. */
export function moveFormation(st: GameState, c: Country, id: string, hq: string): string | null {
  const f = c.formations?.find((x) => x.id === id); if (!f) return 'No such formation';
  const r = st.regions.find((x) => x.id === hq); if (!r || r.owner !== c.id) return 'Headquarters must be a region of this country';
  if (f.hq === hq) return 'Already there';
  const m = marchMonths(f.hq, hq); f.hq = hq; f.transitUntil = st.tick + m;
  return null;
}

/** MIL-05: battalions of a formation by arm (soldiers / BATTALION, split by its doctrine) and the unit type fielded. */
export function formationBattalions(c: Country, f: Formation): { arm: Arm; count: number; target?: number; unit: string }[] {
  const n = formationManpower(c, f) / BATTALION; const mix = formationMix(f) ?? doctrineMix(c, undefined);
  return ARMS.map((arm) => ({ arm, count: Math.round(n * mix[arm]), target: f.battalions ? Math.max(0, f.battalions[arm] ?? 0) : undefined, unit: fieldedUnit(c, arm).vi })).filter((b) => b.count > 0 || (b.target ?? 0) > 0);
}

/** MIL-05b: the formation's own arm mix (from its battalions, else its doctrine), or null = the country's mix. */
export function formationMix(f: Formation): Record<Arm, number> | null {
  if (f.battalions) { const t = fshare(f); if (t > 0) return Object.fromEntries(ARMS.map((a) => [a, Math.max(0, f.battalions![a] ?? 0) / t])) as Record<Arm, number>; }
  return f.doctrine && DOCTRINES[f.doctrine] ? DOCTRINES[f.doctrine].mix : null;
}
export const BATTALIONS_MAX = 999;
/** The player's army target follows the battalions of its formations (V3: recruitment raises the target; soldiers arrive over months). */
function syncTarget(c: Country) { if ((c.formations ?? []).some((f) => f.battalions)) c.army.target = (c.formations ?? []).reduce((s, f) => s + fshare(f), 0) * BATTALION; }
/** Player command: add or remove battalions of an arm in a formation. The first use turns every formation to battalions
 * (initialised from its current soldiers) so that all formations are counted the same way. */
export function setFormationBattalions(c: Country, id: string, arm: string, delta: number, capBattalions = Infinity): string | null {
  const f = c.formations?.find((x) => x.id === id); if (!f) return 'No such formation';
  if (!(ARMS as string[]).includes(arm)) return 'Unknown arm';
  if (!Number.isInteger(delta) || Math.abs(delta) > 100) return 'Invalid change';
  if (!c.formations!.some((x) => x.battalions)) for (const x of c.formations!) x.battalions = Object.fromEntries(formationBattalions(c, x).map((b) => [b.arm, b.count]));
  const b = f.battalions ??= {};
  const next = Math.max(0, Math.min(BATTALIONS_MAX, (b[arm as Arm] ?? 0) + delta));
  const total = c.formations!.reduce((s, x) => s + fshare(x), 0) - (b[arm as Arm] ?? 0) + next;
  if (delta > 0 && total > capBattalions) return `Vượt giới hạn tuyển quân (${Math.floor(capBattalions)} tiểu đoàn)`;
  b[arm as Arm] = next;
  syncTarget(c);
  return null;
}
