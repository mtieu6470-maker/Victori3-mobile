// MIL-03: army composition (unit types by era) and mobilisation (V3 reference: battalions of infantry, artillery
// and cavalry whose types advance with technology; mobilising raises the army for a crisis or war at a cost).
// Original types, numbers and rules. Effects are normalised so the default composition changes nothing: the
// historical calibration of battles is unchanged unless a country chooses a different doctrine or mobilises.
import type { Country } from '../types';

export type Arm = 'infantry' | 'artillery' | 'cavalry';
/** Unit types by arm in order of advancement, with the idea that unlocks each. */
export const UNIT_TYPES: Record<Arm, { id: string; vi: string; tech?: string; off: number; def: number; cost: number; optional?: boolean }[]> = {
  infantry: [
    { id: 'irregular_infantry', vi: 'Bộ binh dân binh', off: 0.8, def: 0.85, cost: 0.7, optional: true },
    { id: 'line_infantry', vi: 'Bộ binh dàn hàng', off: 1, def: 1, cost: 1 },
    { id: 'skirmish_infantry', vi: 'Bộ binh tán binh', tech: 'rifled_muskets', off: 1.1, def: 1.15, cost: 1.1 },
    { id: 'trench_infantry', vi: 'Bộ binh chiến hào', tech: 'machine_guns', off: 1.15, def: 1.45, cost: 1.25 },
    { id: 'squad_infantry', vi: 'Bộ binh tiểu đội', tech: 'tanks', off: 1.45, def: 1.6, cost: 1.45 },
    { id: 'airborne_infantry', vi: 'Lính dù', tech: 'airborne_operations', off: 1.6, def: 1.35, cost: 1.7, optional: true }, // MIL-06: strikes hard, holds less
    { id: 'marine_infantry', vi: 'Thủy quân lục chiến', tech: 'amphibious_warfare', off: 1.5, def: 1.5, cost: 1.6, optional: true }, // MIL-06
    { id: 'mechanized_infantry', vi: 'Bộ binh cơ giới', tech: 'jet_aircraft', off: 1.8, def: 1.9, cost: 1.8 },
    { id: 'combined_arms_infantry', vi: 'Bộ binh hợp đồng binh chủng', tech: 'combined_arms_doctrine', off: 2.2, def: 2.2, cost: 2.2 },
  ],
  artillery: [
    { id: 'cannon_artillery', vi: 'Pháo nòng trơn', off: 1, def: 1, cost: 1 },
    { id: 'mobile_artillery', vi: 'Pháo cơ động', tech: 'rifled_artillery', off: 1.2, def: 1.15, cost: 1.15 },
    { id: 'shrapnel_artillery', vi: 'Pháo bắn nhanh', tech: 'quick_firing_artillery', off: 1.5, def: 1.4, cost: 1.35 },
    { id: 'siege_artillery', vi: 'Pháo hạng nặng', tech: 'high_speed_steel', off: 1.75, def: 1.5, cost: 1.55 },
    { id: 'self_propelled_artillery', vi: 'Pháo tự hành', tech: 'self_propelled_guns', off: 1.95, def: 1.6, cost: 1.75 }, // MIL-06
    { id: 'rocket_artillery', vi: 'Pháo phản lực', tech: 'ballistic_missiles', off: 2.1, def: 1.8, cost: 1.9 },
    { id: 'precision_artillery', vi: 'Pháo dẫn đường chính xác', tech: 'precision_munitions', off: 2.5, def: 2.1, cost: 2.3 },
  ],
  cavalry: [
    { id: 'hussars', vi: 'Kỵ binh nhẹ', off: 1, def: 1, cost: 1 },
    { id: 'cuirassiers', vi: 'Kỵ binh giáp nặng', tech: 'heavy_cavalry_reform', off: 1.08, def: 1.04, cost: 1.12 },
    { id: 'lancers', vi: 'Kỵ binh thương', tech: 'lancer_squadrons', off: 1.12, def: 1, cost: 1.1 },
    { id: 'dragoons', vi: 'Kỵ binh long kỵ', tech: 'breech_loading_rifles', off: 1.1, def: 1.1, cost: 1.15 },
    { id: 'armoured_cars', vi: 'Xe bọc thép', tech: 'motor_cars', off: 1.4, def: 1.25, cost: 1.4 },
    { id: 'tank_corps', vi: 'Thiết giáp', tech: 'tanks', off: 1.9, def: 1.5, cost: 1.8 },
    { id: 'air_cavalry', vi: 'Trực thăng tấn công', tech: 'rotary_wing_aircraft', off: 2.1, def: 1.6, cost: 2 },
    { id: 'main_battle_tanks', vi: 'Xe tăng chiến đấu chủ lực', tech: 'main_battle_tanks', off: 2.4, def: 2, cost: 2.2 },
  ],
};
/** Relative strength of each arm (artillery hits hard and holds; cavalry strikes but is fragile) and cost. */
export const ARM = { infantry: { off: 1, def: 1.1, cost: 1 }, artillery: { off: 1.3, def: 1.2, cost: 1.8 }, cavalry: { off: 1.2, def: 0.8, cost: 1.4 } } as const;

/** Doctrines: the player's (and AI's) choice of composition. */
export const DOCTRINES: Record<string, { vi: string; mix: Record<Arm, number> }> = {
  balanced: { vi: 'Cân bằng', mix: { infantry: 0.6, artillery: 0.25, cavalry: 0.15 } },
  artillery: { vi: 'Nặng pháo binh', mix: { infantry: 0.5, artillery: 0.4, cavalry: 0.1 } },
  mobile: { vi: 'Kỵ binh cơ động', mix: { infantry: 0.5, artillery: 0.2, cavalry: 0.3 } },
  mass_infantry: { vi: 'Bộ binh đông đảo', mix: { infantry: 0.8, artillery: 0.15, cavalry: 0.05 } },
};
const DEFAULT = DOCTRINES.balanced.mix;
const sum = (m: Record<Arm, number>, f: (a: Arm) => number) => (Object.keys(m) as Arm[]).reduce((s, a) => s + m[a] * f(a), 0);
const BASE = { off: sum(DEFAULT, (a) => ARM[a].off), def: sum(DEFAULT, (a) => ARM[a].def), cost: sum(DEFAULT, (a) => ARM[a].cost) };

/** The most advanced unit type of an arm the country knows. */
export function unitType(c: Pick<Country, 'techs'>, arm: Arm) {
  let best = UNIT_TYPES[arm].find((u) => !u.optional)!;
  for (const u of UNIT_TYPES[arm]) if (!u.optional && (!u.tech || c.techs.includes(u.tech)) && u.off + u.def >= best.off + best.def) best = u;
  return best;
}
/** MIL-04: unit types of an arm the country can field (known technology). */
export const unlockedUnits = (c: Pick<Country, 'techs'>, arm: Arm) => UNIT_TYPES[arm].filter((u) => !u.tech || c.techs.includes(u.tech));
/** MIL-04: the unit type the country fields: its chosen default if still available, else the best known. */
export function fieldedUnit(c: Pick<Country, 'techs' | 'army'>, arm: Arm) {
  const id = c.army.unitChoice?.[arm];
  return (id && unlockedUnits(c, arm).find((u) => u.id === id)) || unitType(c, arm);
}
/** MIL-04: strength and cost of the chosen types relative to the best known ones (1 / 1 without a choice). */
function choiceFactors(c: Country, m: Record<Arm, number>): { off: number; def: number; cost: number } {
  if (!c.army.unitChoice) return { off: 1, def: 1, cost: 1 };
  const r = (k: 'off' | 'def' | 'cost') => sum(m, (a) => fieldedUnit(c, a)[k] / unitType(c, a)[k] * ARM[a][k === 'cost' ? 'cost' : k]) / sum(m, (a) => ARM[a][k === 'cost' ? 'cost' : k]);
  return { off: r('off'), def: r('def'), cost: r('cost') };
}
const mixOf = (c: Country) => DOCTRINES[c.army.doctrine ?? 'balanced']?.mix ?? DEFAULT;

/**
 * Battle multipliers from doctrine (normalised to the balanced mix; mobilisation is counted in armyStrength). Unit-type advances are
 * already represented by the army-quality technologies; here they only refine the doctrine's arms relative to
 * the infantry baseline, so a country's own techs are not counted twice.
 */
export function armyFactors(c: Country): { off: number; def: number; cost: number } {
  const m = mixOf(c);
  const rel = (a: Arm, k: 'off' | 'def') => unitType(c, a)[k] / unitType(c, 'infantry')[k];
  const off = sum(m, (a) => ARM[a].off * rel(a, 'off')) / sum(DEFAULT, (a) => ARM[a].off * rel(a, 'off'));
  const def = sum(m, (a) => ARM[a].def * rel(a, 'def')) / sum(DEFAULT, (a) => ARM[a].def * rel(a, 'def'));
  const ch = choiceFactors(c, m); // MIL-04: chosen unit types (older = weaker but cheaper)
  return { off: off * ch.off, def: def * ch.def, cost: sum(m, (a) => ARM[a].cost) / BASE.cost * ch.cost };
}
void BASE;

/** Mobilisation: a stronger army (reserves called up) at a monthly cost and some labour lost. */
export const MOBILIZE = { strength: 1.15, costShare: 0.12, manpowerCap: 1.5 } as const;

/** MIL-04: naval classes by technology (the most advanced known class leads the fleet; display and naming). */
export const SHIP_CLASSES: { id: string; vi: string; tech?: string }[] = [
  { id: 'ship_of_the_line', vi: 'Tàu chiến tuyến buồm' },
  { id: 'screw_frigate', vi: 'Khinh hạm chân vịt', tech: 'screw_frigates' },
  { id: 'ironclad', vi: 'Tàu bọc sắt', tech: 'ironclads' },
  { id: 'monitor', vi: 'Tàu monitor ven biển', tech: 'monitors' }, // MIL-06
  { id: 'torpedo_boat', vi: 'Tàu phóng lôi', tech: 'torpedo_boats' },
  { id: 'steel_cruiser', vi: 'Tuần dương hạm thép', tech: 'steel_warships' },
  { id: 'protected_cruiser', vi: 'Tuần dương hạm bảo vệ', tech: 'protected_cruisers' }, // MIL-06
  { id: 'pre_dreadnought', vi: 'Thiết giáp hạm tiền-dreadnought', tech: 'pre_dreadnought_battleships' }, // MIL-06
  { id: 'destroyer', vi: 'Khu trục hạm', tech: 'torpedo_boat_destroyers' }, // MIL-06
  { id: 'coastal_submarine', vi: 'Tàu ngầm đời đầu', tech: 'early_submarines' }, // MIL-06
  { id: 'dreadnought', vi: 'Thiết giáp hạm dreadnought', tech: 'dreadnoughts' },
  { id: 'battlecruiser', vi: 'Tuần dương chiến đấu', tech: 'battlecruisers' }, // MIL-06
  { id: 'light_cruiser', vi: 'Tuần dương hạng nhẹ', tech: 'light_cruisers' }, // MIL-06
  { id: 'seaplane_tender', vi: 'Tàu chở thủy phi cơ', tech: 'seaplane_tenders' }, // MIL-06
  { id: 'submarine', vi: 'Tàu ngầm diesel-điện', tech: 'diesel_electric_submarines' },
  { id: 'aircraft_carrier', vi: 'Tàu sân bay', tech: 'aircraft_carriers' },
  { id: 'landing_ship', vi: 'Tàu đổ bộ', tech: 'amphibious_warfare' }, // MIL-06 (auxiliary)
  { id: 'supply_ship', vi: 'Tàu tiếp tế', tech: 'underway_replenishment' }, // MIL-06 (auxiliary)
  { id: 'supercarrier', vi: 'Siêu hàng không mẫu hạm', tech: 'supercarriers' }, // MIL-06
  { id: 'nuclear_submarine', vi: 'Tàu ngầm hạt nhân', tech: 'nuclear_submarines' },
  { id: 'ballistic_missile_submarine', vi: 'Tàu ngầm tên lửa đạn đạo', tech: 'ballistic_missile_submarines' }, // MIL-06
  { id: 'missile_destroyer', vi: 'Khu trục hạm tên lửa', tech: 'guided_missile_ships' },
];
export const shipClasses = (c: Pick<Country, 'techs'>) => SHIP_CLASSES.filter((s) => !s.tech || c.techs.includes(s.tech));

/**
 * MIL-05: offence/defence of an arm mix relative to the country's own doctrine mix (1 / 1 when equal), with the
 * country's best unit types. Used for a formation that follows its own doctrine (formations.ts).
 */
export function mixFactors(c: Country, mix: Record<Arm, number>): { off: number; def: number } {
  const own = mixOf(c);
  const rel = (a: Arm, k: 'off' | 'def') => unitType(c, a)[k] / unitType(c, 'infantry')[k];
  const f = (m: Record<Arm, number>, k: 'off' | 'def') => sum(m, (a) => ARM[a][k] * rel(a, k));
  return { off: f(mix, 'off') / f(own, 'off'), def: f(mix, 'def') / f(own, 'def') };
}
export const ARMS: Arm[] = ['infantry', 'artillery', 'cavalry'];
/** MIL-05: soldiers per battalion (display and battalion counts). */
export const BATTALION = 1000;
export const doctrineMix = (c: Country, doctrine?: string) => (doctrine && DOCTRINES[doctrine]?.mix) || mixOf(c);
