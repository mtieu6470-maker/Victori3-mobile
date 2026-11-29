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
// NAVY-CAL-01 (after the AI naval share became need-based, navalNeed.ts): 1890–1950 anchors scaled down (x0.8 1890,
// x0.7 1900, x0.67 1914–1930, x0.75 1940, x0.85 1950) so that the 1914 sourced benchmark of five navies (UK, Germany,
// France, USA; Japan excluded, its simulated economy is far too small) is met on aggregate (tools/navy-calib.ts,
// historical_data/navy/naval_counts_by_class.csv). 1960+ unchanged: the 2026 gaps come from simulated economies.
import type { Country, GameState } from '../types';

export const SHIP_COST_BASE = 150000;
const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1836, 4.2e6], [1850, 5.8e6], [1860, 8.9e6], [1870, 12e6], [1880, 17e6], [1890, 19.2e6], [1900, 21.7e6], [1914, 23.5e6],
  [1920, 34.8e6], [1930, 53.6e6], [1940, 63.8e6], [1950, 93.5e6], [1960, 203e6], [1970, 392e6], [1980, 500e6], [1990, 820e6],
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

// FLEET-02: composition of the fleet by role (derived, no state). Role shares of principal combatants at sourced
// benchmark dates, from historical_data/navy/naval_counts_by_class.csv (ChatGPT CG-152, sources H01–H09 in
// SOURCES_CG152_CG153.md), grouped by `tools/navy-calib.ts`-style rules: capital = ships of the line, battleships,
// (pre-/semi-)dreadnoughts, battlecruisers; cruiser = frigates before 1900 and all cruisers; screen = destroyers,
// sloops, brigs, modern frigates and the 2026 "large/small combat" groups; submarine; carrier. Torpedo boats, monitors,
// coast-defence ships, floating batteries, patrol, mine-warfare and amphibious ships are not principal combatants.
// Shares between benchmark years are interpolated linearly (shares only; counts come from the simulation).
export type FleetRole = 'capital' | 'cruiser' | 'screen' | 'submarine' | 'carrier';
export const FLEET_ROLES: FleetRole[] = ['capital', 'cruiser', 'screen', 'submarine', 'carrier'];
export const ROLE_VI: Record<FleetRole, string> = { capital: 'Tàu chủ lực', cruiser: 'Tuần dương', screen: 'Hộ tống, khu trục', submarine: 'Tàu ngầm', carrier: 'Tàu sân bay' };
/** [year, n ships behind the shares, shares]; basis in the comment of each row. */
export const ROLE_MIX: ReadonlyArray<readonly [number, number, Readonly<Partial<Record<FleetRole, number>>>]> = [
  [1836, 49, { capital: 0.551, cruiser: 0.245, screen: 0.204 }], // H01 Russian Kronstadt fleet 1836
  [1900, 22, { capital: 0.364, cruiser: 0.591, submarine: 0.045 }], // H06 US Navy Dec 1900 (small sample, no destroyers yet)
  [1914, 1157, { capital: 0.169, cruiser: 0.216, screen: 0.43, submarine: 0.184, carrier: 0.001 }], // H03–H06 UK, FR, DE, JP, US 1914
  [1930, 223, { capital: 0.072, cruiser: 0.09, screen: 0.462, submarine: 0.363, carrier: 0.013 }], // H06 US Jul 1930
  [1945, 1164, { capital: 0.02, cruiser: 0.062, screen: 0.634, submarine: 0.199, carrier: 0.085 }], // H06 US Aug 1945 (wartime peak)
  [1980, 326, { cruiser: 0.08, screen: 0.506, submarine: 0.374, carrier: 0.04 }], // H06 US Sep 1980
  [2026, 580, { screen: 0.669, submarine: 0.302, carrier: 0.029 }], // H09 eight navies 1 Jan 2026
];
/** Role of each technology class in armyComposition.SHIP_CLASSES (CG-153 ship_classes_mapping.csv). */
export const CLASS_ROLE: Record<string, FleetRole | 'auxiliary'> = {
  ship_of_the_line: 'capital', screw_frigate: 'cruiser', ironclad: 'capital', torpedo_boat: 'screen', steel_cruiser: 'cruiser',
  dreadnought: 'capital', submarine: 'submarine', aircraft_carrier: 'carrier', nuclear_submarine: 'submarine', missile_destroyer: 'screen',
  // MIL-06; auxiliaries (landing and supply ships) are not principal combatants and never take a share of navy.strength
  monitor: 'capital', protected_cruiser: 'cruiser', pre_dreadnought: 'capital', destroyer: 'screen', coastal_submarine: 'submarine',
  battlecruiser: 'capital', light_cruiser: 'cruiser', seaplane_tender: 'carrier', landing_ship: 'auxiliary', supply_ship: 'auxiliary',
  supercarrier: 'carrier', ballistic_missile_submarine: 'submarine',
};
/** Roles a navy can field without a specific class: capital ships, cruising ships and small escorts exist from 1836. */
const ALWAYS: FleetRole[] = ['capital', 'cruiser', 'screen'];

export function roleShares(year: number): Record<FleetRole, number> {
  const a = ROLE_MIX; let i = 1;
  while (i < a.length - 1 && year > a[i][0]) i++;
  const [y0, , s0] = a[i - 1], [y1, , s1] = a[i];
  const t = Math.max(0, Math.min(1, (year - y0) / (y1 - y0)));
  const out = {} as Record<FleetRole, number>;
  for (const r of FLEET_ROLES) out[r] = (s0[r] ?? 0) * (1 - t) + (s1[r] ?? 0) * t;
  return out;
}

export interface FleetPart { role: FleetRole; ships: number; lead: string | null }
/**
 * Estimated split of `navy.strength` by role at `year`, restricted to roles the country can field: a submarine or
 * carrier role needs a class of that role in `classes` (pass armyComposition.shipClasses(c)). Shares of missing roles
 * are spread over the others; the parts sum to the strength. `lead` is the newest class id of the role, if any.
 */
export function fleetComposition(c: Pick<Country, 'navy'>, year: number, classes: ReadonlyArray<{ id: string }>): FleetPart[] {
  const sh = roleShares(year);
  const has = (r: FleetRole) => ALWAYS.includes(r) || classes.some((k) => CLASS_ROLE[k.id] === r);
  const ok = FLEET_ROLES.filter(has); const tot = ok.reduce((s, r) => s + sh[r], 0) || 1;
  return ok.map((role) => {
    const lead = [...classes].reverse().find((k) => CLASS_ROLE[k.id] === role)?.id ?? null;
    return { role, ships: c.navy.strength * sh[role] / tot, lead };
  }).filter((p) => p.ships > 0);
}

/** Role of a sourced class/group label (naval_counts_by_class.csv) at a year, or null when it is not a principal
 * combatant. The single place where ROLE_MIX grouping rules live (used by tools/navy-calib.ts and the tests). */
export function principalRole(cls: string, year: number): FleetRole | null {
  if (cls === 'frigate') return year < 1900 ? 'cruiser' : 'screen';
  if (['ship_of_the_line', 'battleship', 'dreadnought', 'dreadnought_battleship', 'pre_dreadnought', 'pre_dreadnought_battleship', 'semi_dreadnought', 'battlecruiser'].includes(cls)) return 'capital';
  if (cls.includes('cruiser') && !cls.includes('missile') && !cls.includes('combined')) return 'cruiser';
  if (['destroyer', 'sloop', 'brig', 'small_combat', 'large_combat'].includes(cls)) return 'screen';
  if (['submarine', 'attack_submarine', 'strategic_submarine', 'submarine_non_ssbn_row', 'ballistic_missile_submarine_ssbn'].includes(cls)) return 'submarine';
  if (['aircraft_carrier', 'fleet_aircraft_carrier', 'escort_aircraft_carrier', 'seaplane_carrier'].includes(cls)) return 'carrier';
  return null;
}
