// REVOLUTION-01: V3-style revolutions (reference: a radical movement whose demand is refused builds a revolution
// that ends in a civil war; original rules and numbers). Applies where movements bite (Sandbox, and the player's own
// country); Historical Mode AI keeps its calibrated regime timeline (politics.ts revolutionCheck).
//
// A movement with high activism and support whose demand is unmet starts a revolution. Its progress (0-100 %) grows
// with activism × support and the country's radicals, faster when legitimacy is low; it falls back when the demand
// is met, the movement is repressed or fades. At 100 % the states where radicals are strongest break away as a
// revolutionary government with the movement's law, taking a share of the army, and a civil war begins (war goal
// 'overthrow': if the rebels win, their laws and leader replace the government's). The government can concede the
// demand (law enacted, legitimacy cost, the revolution ends) or repress the movement (politicalMovements.ts).
import { clamp, log } from '../core';
import type { Country, GameState } from '../types';
import type { LawGroup } from '../data/dbTypes';
import { regionsOf } from '../cache';
import { MOVEMENTS, movementDemand, movementSupport, movementsBite, suppressMovement } from './politicalMovements';
import { setLaw } from './politics';
import { createNation } from '../world';
import { declareWar } from './diplomacy';

export interface Revolution { movement: string; progress: number; since: number }

/** Design parameters. */
export const REVOLUTION = {
  /** A movement starts a revolution at this activism and support. */
  activism: 0.5, support: 0.2,
  /** Monthly progress: base + scale × activism × support × (1 + 2 × radicalism) × (low legitimacy factor). */
  base: 0.01, scale: 0.25,
  /** Monthly fall when the movement no longer qualifies. */
  decay: 0.05,
  /** Legitimacy cost of conceding; share of states (by radicalism) and of the army the rebels take. */
  concedeLegitimacy: 8, stateShare: 0.35, armyShare: 0.4,
  /** AI: concede at this progress unless autocratic; autocracies repress. */
  aiAct: 0.5,
} as const;

const qualifies = (st: GameState, c: Country, id: string) => {
  const m = c.polMovements?.[id]; if (!m || !movementDemand(c, id)) return false;
  if (m.suppressedUntil !== undefined && st.tick < m.suppressedUntil) return false;
  return m.activism >= REVOLUTION.activism && movementSupport(st, c, id) >= REVOLUTION.support;
};
const pressure = (st: GameState, c: Country, id: string) => (c.polMovements?.[id]?.activism ?? 0) * movementSupport(st, c, id);

/** The monthly change of a running revolution (for the UI and the rule). */
export function revolutionRate(st: GameState, c: Country, id: string): number {
  if (!qualifies(st, c, id)) return -REVOLUTION.decay;
  const legit = clamp((70 - c.legitimacy) / 50, 0.3, 1.5);
  return REVOLUTION.base + REVOLUTION.scale * pressure(st, c, id) * (1 + 2 * c.radicalism) * legit;
}

/** The government gives in: the demanded law is enacted now; the revolution ends. */
export function concedeRevolution(st: GameState, c: Country): string | null {
  const r = c.revolution; if (!r) return 'No revolution';
  const dem = movementDemand(c, r.movement); if (!dem) { delete c.revolution; return null; }
  setLaw(st, c, dem[0] as LawGroup, dem[1], 'concession to the revolution');
  c.legitimacy = clamp(c.legitimacy - REVOLUTION.concedeLegitimacy, 0, 100);
  const m = c.polMovements?.[r.movement]; if (m) m.activism *= 0.4;
  log(st, { type: 'politics', text: `${c.name} gives in to the ${MOVEMENTS[r.movement].en.toLowerCase()}: the revolution is averted.`, textVi: `${c.nameVi} nhượng bộ ${MOVEMENTS[r.movement].vi.toLowerCase()}: cách mạng được tránh.`, actors: [c.id] });
  delete c.revolution; return null;
}

/** The revolution breaks out: the most radical states form a revolutionary government and a civil war begins. */
export function breakOut(st: GameState, c: Country): string | null {
  const r = c.revolution!; delete c.revolution;
  const regs = regionsOf(st, c.id).filter((x) => x.id !== c.capital).sort((a, b) => b.radical - a.radical || a.id.localeCompare(b.id));
  const n = Math.max(1, Math.round(regs.length * REVOLUTION.stateShare)); const take = regs.slice(0, n).map((x) => x.id);
  if (!take.length) return null;
  const mv = MOVEMENTS[r.movement]; const dem = movementDemand(c, r.movement);
  const id = createNation(st, `rev_${c.id.toLowerCase()}`, take, c.id, 'revolution', c, { en: `${c.name} (revolutionaries)`, vi: `Phe cách mạng ${c.nameVi}` });
  const rebel = st.countries[id]; if (!rebel) return null;
  rebel.kind = 'rebel'; rebel.color = '#b5443e';
  if (dem) (rebel.laws as Record<string, string>)[dem[0]] = dem[1];
  const men = Math.round(c.army.manpower * REVOLUTION.armyShare); c.army.manpower -= men; c.army.target = Math.max(0, c.army.target - men);
  rebel.army = { ...c.army, manpower: men, target: men };
  rebel.leader = { name: c.polMovements?.[r.movement]?.agitator ?? `Leader of the ${mv.en.toLowerCase()} (generated)`, born: st.date.y - 40, since: st.date.y, historical: false };
  declareWar(st, id, c.id, [{ by: id, type: 'overthrow', target: c.id }], `${c.name} Revolution`, 'civil');
  log(st, { type: 'revolution', text: `Revolution in ${c.name}: the ${mv.en.toLowerCase()} takes up arms; civil war.`, textVi: `Cách mạng ở ${c.nameVi}: ${mv.vi.toLowerCase()} cầm vũ khí; nội chiến bùng nổ.`, actors: [c.id, id] });
  return id;
}

export function revolutionMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.alive || c.decentralized || c.kind === 'rebel' || !movementsBite(st, c)) { if (c.revolution && !c.alive) delete c.revolution; continue; }
    if (st.wars.some((w) => w.kind === 'civil' && (w.defenders.leader === c.id || w.attackers.leader === c.id))) continue; // its own civil war (not one it intervenes in)
    if (!c.revolution) {
      const best = Object.keys(c.polMovements ?? {}).filter((id) => qualifies(st, c, id)).sort((a, b) => pressure(st, c, b) - pressure(st, c, a) || a.localeCompare(b))[0];
      if (!best) continue;
      c.revolution = { movement: best, progress: 0, since: st.tick };
      log(st, { type: 'revolution', text: `A revolution is brewing in ${c.name} (${MOVEMENTS[best].en.toLowerCase()}).`, textVi: `Cách mạng đang hình thành ở ${c.nameVi} (${MOVEMENTS[best].vi.toLowerCase()}).`, actors: [c.id] });
    }
    const r = c.revolution;
    r.progress = clamp(r.progress + revolutionRate(st, c, r.movement), 0, 1);
    if (r.progress <= 0) { delete c.revolution; continue; }
    if (c.id !== st.player && r.progress >= REVOLUTION.aiAct) {
      const autocratic = c.laws.power === 'autocracy' || c.laws.power === 'one_party_state' || c.laws.power === 'theocracy';
      if (autocratic && suppressMovement(st, c, r.movement)) continue;
      concedeRevolution(st, c); continue;
    }
    if (r.progress >= 1) breakOut(st, c);
  }
}
