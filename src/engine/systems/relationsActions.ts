// DIPACT-01: improving or damaging relations is an ongoing diplomatic action (V3 reference: such actions run over time
// and tie up diplomatic capacity). It replaces the player's instant +3 per click. Original numbers: while an action
// runs, relations move RELACT.step per month toward RELACT.cap (improve) or RELACT.floor (damage); each action ties up
// INFLUENCE.relations. AI countries keep their quarterly improvement (ai.ts), which moves relations at the same pace
// (+3 every three months). Deterministic; no draws from the simulation RNG.
import type { Country, GameState } from '../types';
import { addRel, getRel } from '../core';
import { influenceBlocker } from './influence';

export const RELACT = { step: 1, cap: 60, floor: -60 } as const;
export type RelAction = 'improve' | 'damage';

/** Start (on) or stop an action toward `target`; switching between improve and damage keeps the influence slot. */
export function setRelAction(st: GameState, c: Country, target: string, action: RelAction, on: boolean): string | null {
  if (!st.countries[target]?.alive || target === c.id) return 'Invalid target';
  if (action !== 'improve' && action !== 'damage') return 'Unknown action';
  if (!on) {
    if (c.relActions?.[target] === action) { delete c.relActions[target]; if (!Object.keys(c.relActions).length) delete c.relActions; }
    return null;
  }
  if (c.relActions?.[target] === action) return 'Already in progress';
  if (!c.relActions?.[target]) { const why = influenceBlocker(st, c.id, 'relations'); if (why) return why; }
  (c.relActions ??= {})[target] = action;
  return null;
}

/** Monthly: each running action moves relations one step toward its limit; actions on vanished countries end. */
export function relationsActionsMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.relActions) continue;
    if (!c.alive) { delete c.relActions; continue; }
    for (const [t, a] of Object.entries(c.relActions)) {
      if (!st.countries[t]?.alive) { delete c.relActions[t]; continue; }
      const r = getRel(st, c.id, t);
      if (a === 'improve' && r < RELACT.cap) addRel(st, c.id, t, Math.min(RELACT.step, RELACT.cap - r));
      if (a === 'damage' && r > RELACT.floor) addRel(st, c.id, t, -Math.min(RELACT.step, r - RELACT.floor));
    }
    if (!Object.keys(c.relActions).length) delete c.relActions;
  }
}
