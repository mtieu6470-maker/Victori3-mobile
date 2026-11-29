// FLEET-01: real ship counts. `Country.navy.strength` is a NUMBER OF SHIPS (principal-warship equivalents:
// battleships, cruisers, destroyers, carriers and submarines of the era count one each). A ship's price rises with the
// era, so money and count are linked by `shipCost(year)`:
//   monthly navy upkeep = ships * shipCost / 12;  AI target ships = income * 12 * share / shipCost.
// Before FLEET-01 the price was a flat 150 000 and `strength` was invested capital / 150 000 (Britain reached ~110 000
// "ships" in 1914). Formulas that need the old magnitude (steel demand, power score, naval combat ratios) use
// `navyCapital` = ships * shipCost / 150 000, which equals the old value for the same invested capital.
//
// The price table is a CALIBRATION, not sourced data: anchors were chosen so that Britain, whose Historical-Mode AI
// spends 30–40 % of income on the navy, ends up near 250 principal ships in 1850, ~500 in 1914 and ~100 after 1990
// (round figures of the right order for the Royal Navy; not a count taken from a source). Other nations scale with the
// capital they invest. Values are ¤ per ship per year.
import type { Country, GameState } from '../types';

export const SHIP_COST_BASE = 150000;
const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1836, 4.2e6], [1850, 5.8e6], [1860, 8.9e6], [1870, 12e6], [1880, 17e6], [1890, 24e6], [1900, 31e6], [1914, 35e6],
  [1920, 52e6], [1930, 80e6], [1940, 85e6], [1950, 110e6], [1960, 203e6], [1970, 392e6], [1980, 500e6], [1990, 820e6],
  [2026, 1.8e9],
];

/** Price of one ship per year at a (fractional) calendar year; log-linear between anchors, flat outside them. */
export function shipCost(year: number): number {
  const a = ANCHORS;
  if (year <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) {
    if (year <= a[i][0]) {
      const [y0, c0] = a[i - 1], [y1, c1] = a[i];
      return c0 * Math.pow(c1 / c0, (year - y0) / (y1 - y0));
    }
  }
  return a[a.length - 1][1];
}
export const shipCostAt = (st: Pick<GameState, 'date'>): number => shipCost(st.date.y + (st.date.m - 1) / 12);
/** Old-magnitude multiplier: invested capital in units of the former flat ship price. */
export const capitalFactor = (year: number): number => shipCost(year) / SHIP_COST_BASE;
export const navyCapital = (c: Pick<Country, 'navy'>, year: number): number => c.navy.strength * capitalFactor(year);

/**
 * Saves made before FLEET-01 hold strength/target as capital / 150 000. Re-expresses them as ships at the save date;
 * the invested capital is unchanged. Idempotent through `fleetUnit`. Pure: no RNG, clock or I/O.
 */
export function migrateFleetUnits(st: GameState): void {
  if (st.fleetUnit === 'ships') return;
  const k = SHIP_COST_BASE / shipCostAt(st);
  for (const c of Object.values(st.countries ?? {})) {
    if (!c?.navy) continue;
    c.navy.strength *= k; c.navy.target *= k;
  }
  for (const list of Object.values(st.history ?? {})) for (const y of list) { if (typeof y.navy === 'number') y.navy = Math.round(y.navy * SHIP_COST_BASE / shipCost(y.y) * 10) / 10; }
  st.fleetUnit = 'ships';
}
