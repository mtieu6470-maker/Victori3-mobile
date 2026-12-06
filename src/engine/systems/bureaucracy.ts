// BUREAU-01: administrative capacity (V3 reference: a larger state needs a larger bureaucracy; when the bureaucracy
// falls short, the state collects less of what it is owed). Original rules and numbers.
// - Need: the share of income the state must spend on administration (budget.admin) to govern its territory. It grows
//   with the number of regions (square root) and the population (logarithm), is higher with hereditary office-holders
//   and lower with elected ones, and falls with administrative technology.
// - Coverage: budget.admin / need. Below 1, tax efficiency falls by BUREAU.shortfall × (1 − coverage).
// - The AI funds administration at the need (with a small margin), so larger states carry a larger administrative bill.
// Computed each month from the state; nothing is saved.
import type { Country, GameState } from '../types';
import { regionsOf } from '../cache';
import { techEffect } from './economy';

export const BUREAU = {
  base: 0.06, perRegionSqrt: 0.012, perLogPopM: 0.008, shortfall: 0.5, aiMargin: 1.05, aiMax: 0.3,
  law: { hereditary_bureaucrats: 1.15, appointed_bureaucrats: 1, elected_bureaucrats: 0.95 } as Record<string, number>,
} as const;

/** Share of income the state must spend on administration to govern its territory. */
export function adminNeed(st: GameState, c: Country): number {
  const regs = regionsOf(st, c.id);
  if (!regs.length) return 0;
  let pop = 0; for (const r of regs) pop += r.pop;
  const raw = BUREAU.base + BUREAU.perRegionSqrt * Math.sqrt(regs.length) + BUREAU.perLogPopM * Math.log10(1 + pop / 1e6);
  const law = BUREAU.law[(c.laws as Record<string, string>).bureaucracy] ?? 1;
  return raw * law / (1 + Math.max(0, techEffect(c, 'admin_efficiency')));
}
/** Administrative coverage: 1 when the administration budget meets the need (capped at 1). */
export function adminCoverage(st: GameState, c: Country): number {
  const need = adminNeed(st, c);
  return need <= 0 ? 1 : Math.min(1, Math.max(0, c.budget.admin) / need);
}
/** Tax-efficiency penalty from an administration short of its need (0 when covered). */
export const adminShortfall = (st: GameState, c: Country) => BUREAU.shortfall * (1 - adminCoverage(st, c));
/** The AI's administration budget: the need with a margin, at least the former flat 0.15. */
export const aiAdminBudget = (st: GameState, c: Country) => Math.min(BUREAU.aiMax, Math.max(0.15, adminNeed(st, c) * BUREAU.aiMargin));
