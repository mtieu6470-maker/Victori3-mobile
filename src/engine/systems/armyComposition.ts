// MIL-03: army composition (unit types by era) and mobilisation (V3 reference: battalions of infantry, artillery
// and cavalry whose types advance with technology; mobilising raises the army for a crisis or war at a cost).
// Original types, numbers and rules. Effects are normalised so the default composition changes nothing: the
// historical calibration of battles is unchanged unless a country chooses a different doctrine or mobilises.
import type { Country } from '../types';

export type Arm = 'infantry' | 'artillery' | 'cavalry';
/** Unit types by arm in order of advancement, with the idea that unlocks each. */
export const UNIT_TYPES: Record<Arm, { id: string; vi: string; tech?: string; off: number; def: number }[]> = {
  infantry: [
    { id: 'line_infantry', vi: 'Bộ binh dàn hàng', off: 1, def: 1 },
    { id: 'skirmish_infantry', vi: 'Bộ binh tán binh', tech: 'rifled_muskets', off: 1.1, def: 1.15 },
    { id: 'trench_infantry', vi: 'Bộ binh chiến hào', tech: 'machine_guns', off: 1.15, def: 1.45 },
    { id: 'squad_infantry', vi: 'Bộ binh tiểu đội', tech: 'tanks', off: 1.45, def: 1.6 },
    { id: 'mechanized_infantry', vi: 'Bộ binh cơ giới', tech: 'jet_aircraft', off: 1.8, def: 1.9 },
  ],
  artillery: [
    { id: 'cannon_artillery', vi: 'Pháo nòng trơn', off: 1, def: 1 },
    { id: 'mobile_artillery', vi: 'Pháo cơ động', tech: 'rifled_artillery', off: 1.2, def: 1.15 },
    { id: 'shrapnel_artillery', vi: 'Pháo bắn nhanh', tech: 'quick_firing_artillery', off: 1.5, def: 1.4 },
    { id: 'siege_artillery', vi: 'Pháo hạng nặng', tech: 'high_speed_steel', off: 1.75, def: 1.5 },
    { id: 'rocket_artillery', vi: 'Pháo phản lực', tech: 'ballistic_missiles', off: 2.1, def: 1.8 },
  ],
  cavalry: [
    { id: 'hussars', vi: 'Kỵ binh nhẹ', off: 1, def: 1 },
    { id: 'dragoons', vi: 'Kỵ binh long kỵ', tech: 'breech_loading_rifles', off: 1.1, def: 1.1 },
    { id: 'armoured_cars', vi: 'Xe bọc thép', tech: 'motor_cars', off: 1.4, def: 1.25 },
    { id: 'tank_corps', vi: 'Thiết giáp', tech: 'tanks', off: 1.9, def: 1.5 },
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
  let best = UNIT_TYPES[arm][0];
  for (const u of UNIT_TYPES[arm]) if (!u.tech || c.techs.includes(u.tech)) best = u;
  return best;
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
  return { off, def, cost: sum(m, (a) => ARM[a].cost) / BASE.cost };
}
void BASE;

/** Mobilisation: a stronger army (reserves called up) at a monthly cost and some labour lost. */
export const MOBILIZE = { strength: 1.15, costShare: 0.12, manpowerCap: 1.5 } as const;

// MOB-02: mobilisation options (V3 1.5 reference: while mobilised an army can be given options such as rations or
// field hospitals that improve it at an extra cost). Original options, numbers and rules: an option works only while
// the army is mobilised, needs its technology, and adds a share of the army's cost each month.
export type MobOption = 'rations' | 'field_hospitals' | 'rail_transport';
export const MOB_OPTIONS: Record<MobOption, { vi: string; note: string; tech?: string; cost: number }> = {
  rations: { vi: 'Khẩu phần đầy đủ', note: 'Tinh thần +0,05.', cost: 0.06 },
  field_hospitals: { vi: 'Quân y dã chiến', note: 'Thương vong −15% (−25% khi có phẫu thuật vô trùng).', tech: 'anesthesia', cost: 0.12 },
  rail_transport: { vi: 'Vận tải đường sắt', note: 'Tiếp tế +0,1 (vượt mức 1).', tech: 'railway_mobilization', cost: 0.08 },
};
export const MOB = { morale: 0.05, casualties: 0.85, casualtiesAntiseptic: 0.75, supply: 0.1, aiRichMonths: 12, aiMonths: 6 } as const;

export const mobOptionAvailable = (c: Pick<Country, 'techs'>, o: MobOption) => !!MOB_OPTIONS[o] && (!MOB_OPTIONS[o].tech || c.techs.includes(MOB_OPTIONS[o].tech!));
/** Whether option `o` is in effect (chosen, available and the army mobilised). */
export const mobActive = (c: Country, o: MobOption) => !!c.army.mobilized && !!c.army.mobOptions?.includes(o) && mobOptionAvailable(c, o);
/** Extra share of the army's cost from the options in effect. */
export const mobCostShare = (c: Country) => (Object.keys(MOB_OPTIONS) as MobOption[]).reduce((s, o) => s + (mobActive(c, o) ? MOB_OPTIONS[o].cost : 0), 0);
/** Casualty multiplier from field hospitals. */
export const mobCasualties = (c: Country) => (mobActive(c, 'field_hospitals') ? (c.techs.includes('antiseptic_surgery') ? MOB.casualtiesAntiseptic : MOB.casualties) : 1);

/** AI: while mobilised, a country with money to spare takes the options it can afford (cheapest first by value). */
export function aiMobOptions(c: Country): MobOption[] | undefined {
  if (!c.army.mobilized) return undefined;
  const months = c.treasury / Math.max(1, c.income);
  const want: MobOption[] = months >= MOB.aiRichMonths ? ['field_hospitals', 'rations', 'rail_transport'] : months >= MOB.aiMonths ? ['field_hospitals'] : [];
  const ok = want.filter((o) => mobOptionAvailable(c, o));
  return ok.length ? ok : undefined;
}
