/**
 * WAR-DEV-01: war devastates the land it is fought over.
 *
 * - Every battle devastates the region where it is fought, more when the losses are large for the region's
 *   population (V3 reference: battles devastate the province they are fought in). Before, a region was devastated
 *   only when it changed hands, so years of fighting over one region (the Taiping capital, 1853-64) left none.
 * - Devastation destroys part of the crop of those who eat what they grow, as a blight does (hardship.ts
 *   `subsistenceFamine`): fields burned, grain seized, farmers fled. Devastation already cut farm and factory
 *   output and raised the death rate (economy.ts, population.ts) and decays by 0.01 a month (population.ts).
 *
 * Numbers are original design parameters, not historical data; same rules in both modes.
 */
import type { Region } from '../types';
import { clamp } from '../core';

export const WARDEV = {
  /** Devastation from any battle in a region. */
  battle: 0.01,
  /** Devastation per unit of the battle's losses (both sides) relative to the region's population. */
  losses: 5,
  /** Most devastation one battle adds. */
  maxBattle: 0.05,
  /** Most devastation a region can have (as for a region taken in battle). */
  cap: 0.6,
  /** Share of the subsistence farmers' crop lost per unit of devastation. */
  harvest: 0.5,
} as const;

/** Devastation a battle with these losses adds to the region where it is fought. */
export const battleDevastationOf = (r: Pick<Region, 'pop'>, losses: number) =>
  Math.min(WARDEV.maxBattle, WARDEV.battle + (WARDEV.losses * Math.max(0, losses)) / Math.max(1, r.pop));

/** Devastates the region where a battle was fought; returns the devastation added. */
export function devastateByBattle(r: Region, losses: number): number {
  const before = r.devastation;
  r.devastation = clamp(r.devastation + battleDevastationOf(r, losses), 0, WARDEV.cap);
  return r.devastation - before;
}

/** Share of the subsistence crop that devastation destroys. */
export const devastatedHarvest = (r: { devastation?: number }) => (r.devastation ?? 0) * WARDEV.harvest;
