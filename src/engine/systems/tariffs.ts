// TARIFF-02: the player's tariff per good (V3 reference: a tariff or subsidy level per good on top of the trade law).
// A rate is added to the law's rate. It does two things, only for the country that sets it:
//  - the market's import openness for that good moves along the same slope as `opennessFromTariff` (-2.2 per unit);
//  - customs revenue on that good's imports uses law rate + this rate (a subsidy, rate < 0, costs money).
// Absent for AI countries and in saves that never set one, so nothing changes for them.
import type { Country, Good } from '../types';

export const TARIFF_RANGE = { min: -0.1, max: 0.4 } as const;
export const TARIFF_STEP = 0.05;
/** Slope of openness against tariff, as in data/tradePolicy1836 `opennessFromTariff`. */
export const OPENNESS_PER_TARIFF = 2.2;

export const goodTariff = (c: Country, g: Good): number => c.goodTariffs?.[g] ?? 0;

/** Sets (rounded to a 5 % step and clamped) or, at 0, clears the tariff on a good. */
export function setGoodTariff(c: Country, g: Good, rate: number): void {
  const r = Math.round(Math.min(TARIFF_RANGE.max, Math.max(TARIFF_RANGE.min, rate)) / TARIFF_STEP) * TARIFF_STEP;
  const v = Math.round(r * 100) / 100;
  if (v === 0) { if (c.goodTariffs) { delete c.goodTariffs[g]; if (!Object.keys(c.goodTariffs).length) delete c.goodTariffs; } return; }
  (c.goodTariffs ??= {})[g] = v;
}
