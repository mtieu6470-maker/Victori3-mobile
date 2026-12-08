/**
 * SOL-SHOCK-01: shocks reach people and politics.
 *
 * - A failed harvest starves those who eat what they grow, however much grain the market holds: they lose
 *   their crop and have no money to buy food (before, famine came only from market shortage or poor
 *   market access, so the potato blight of 1845-49 left Ireland without famine).
 * - A living standard that falls below the one people are used to makes them radical and angers the
 *   interest groups that speak for them (V3 reference: falling standards of living make radicals). People
 *   get used to a new level over a few years.
 *
 * Rules and numbers are original design parameters, not historical data; same rules in both modes.
 */
import { S, type IG, type Region } from '../types';
import { clamp } from '../core';
import { devastatedHarvest } from './devastation';

export const SOL_SHOCK = {
  /** Famine per unit of crop lost, among those who live off their own fields. */
  subsistence: 1,
  /** Radicalism target per point of living standard below the accustomed level. */
  radical: 1,
  /** Interest-group approval lost per point of its members' living standard below the accustomed level. */
  approval: 40,
  /** Months over which people get used to a new living standard (exponential average). */
  memory: 36,
} as const;

/** Share of a region's people who eat their own harvest: the peasants and the farm labourers (as agriWorkers in economy.ts). */
export const subsistenceShare = (r: Pick<Region, 'strata'>) => r.strata[S.peasants] + 0.3 * r.strata[S.laborers];

/** Famine among the subsistence farmers of a region whose crop failed (blight or drought) or was destroyed by war
 * (WAR-DEV-01: devastation; the larger of the two losses counts). */
export function subsistenceFamine(r: Pick<Region, 'strata' | 'blight'> & { devastation?: number }, tick: number): number {
  const blight = r.blight && r.blight.until > tick ? r.blight.severity : 0;
  const loss = Math.max(blight, devastatedHarvest(r));
  return clamp(loss * subsistenceShare(r) * SOL_SHOCK.subsistence, 0, 1);
}

/** How far a region's living standard is below the one its people are used to (0 when it is not below). */
export const hardship = (r: Pick<Region, 'sol' | 'solRef'>) => Math.max(0, (r.solRef ?? r.sol) - r.sol);

/**
 * Strata that make up each interest group, with the weights of the clout formula (politics.ts).
 * The armed forces are counted from the army, not from the strata.
 */
export const IG_STRATA: Record<Exclude<IG, 'armed_forces'>, [stratum: number, weight: number][]> = {
  landowners: [[S.aristocrats, 40], [S.peasants, 0.2]],
  industrialists: [[S.capitalists, 50]],
  intelligentsia: [[S.middle, 3]],
  petty_bourgeoisie: [[S.middle, 2], [S.artisans, 1.2]],
  clergy: [[S.clergy, 30], [S.peasants, 0.15]],
  rural_folk: [[S.peasants, 0.6]],
  trade_unions: [[S.workers, 1.2], [S.laborers, 0.3]],
};
const STRATA_IGS = Object.keys(IG_STRATA) as Exclude<IG, 'armed_forces'>[];

/**
 * Hardship of each interest group's members: regional hardship weighted by where the members live
 * (population × (0.3 + literacy) × the group's strata, as in the clout formula). None for the armed forces.
 */
export function igHardship(regs: Pick<Region, 'pop' | 'literacy' | 'strata' | 'sol' | 'solRef'>[]): Partial<Record<IG, number>> {
  const out: Partial<Record<IG, number>> = {};
  for (const g of STRATA_IGS) {
    let w = 0, h = 0;
    for (const r of regs) {
      const m = r.pop * (0.3 + r.literacy) * IG_STRATA[g].reduce((s, [i, k]) => s + r.strata[i] * k, 0);
      w += m; h += m * hardship(r);
    }
    out[g] = w > 0 ? h / w : 0;
  }
  return out;
}

/** People get used to their living standard: the accustomed level follows it over SOL_SHOCK.memory months. */
export function adaptSolRef(r: Pick<Region, 'sol' | 'solRef'>, init = false) {
  r.solRef = init || r.solRef === undefined ? r.sol : r.solRef + (r.sol - r.solRef) / SOL_SHOCK.memory;
}
