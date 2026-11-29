// MIL-05: mobilisation options (V3 reference: a mobilised army can be given extra support — supply, medical care,
// ammunition, motor transport — that costs money and goods and needs technology; original list, numbers and wording).
// Options take effect only while the army is mobilised. Player only (the AI never sets them). Deterministic.
import type { Country, Good } from '../types';

export interface MobOption { vi: string; desc: string; tech?: string; cost: number; goods: Partial<Record<Good, number>>; strength?: number; offence?: number; casualties?: number }
/** cost = extra share of army upkeep; goods = units per 1 000 soldiers per month; effects are multipliers. */
export const MOB_OPTIONS: Record<string, MobOption> = {
  supply_trains: { vi: 'Đoàn xe tiếp tế', desc: 'Sức mạnh +5%; tiêu thêm lương thực.', tech: 'railway_mobilization', cost: 0.04, goods: { grain: 6 }, strength: 1.05 },
  field_hospitals: { vi: 'Quân y dã chiến', desc: 'Thương vong −20%; tiêu thêm vải, quần áo và hóa chất.', tech: 'germ_theory', cost: 0.05, goods: { clothes: 2, chemicals: 1 }, casualties: 0.8 },
  extra_ammunition: { vi: 'Đạn dược bổ sung', desc: 'Sức tấn công +8%; tiêu thêm vũ khí.', tech: 'smokeless_powder', cost: 0.05, goods: { arms: 8 }, offence: 1.08 },
  motorized_transport: { vi: 'Vận tải cơ giới', desc: 'Sức mạnh +6%; tiêu thêm động cơ.', tech: 'motorized_logistics', cost: 0.06, goods: { engines: 3 }, strength: 1.06 },
};

export const mobOptions = (c: Country): string[] => (c.mobOptions ?? []).filter((id) => MOB_OPTIONS[id]);
const active = (c: Country) => (c.army.mobilized ? mobOptions(c) : []);
const prod = (c: Country, k: 'strength' | 'offence' | 'casualties') => active(c).reduce((s, id) => s * (MOB_OPTIONS[id][k] ?? 1), 1);
export const mobStrength = (c: Country) => prod(c, 'strength');
export const mobOffence = (c: Country) => prod(c, 'offence');
export const mobCasualties = (c: Country) => prod(c, 'casualties');
export const mobCost = (c: Country) => active(c).reduce((s, id) => s + MOB_OPTIONS[id].cost, 0);
/** Extra goods demand of the active options this month. */
export function mobGoods(c: Country): Partial<Record<Good, number>> {
  const out: Partial<Record<Good, number>> = {}; const k = c.army.manpower / 1000;
  for (const id of active(c)) for (const [g, q] of Object.entries(MOB_OPTIONS[id].goods)) out[g as Good] = (out[g as Good] ?? 0) + q * k;
  return out;
}

/** Player command: turn an option on or off (needs its technology to turn on). */
export function setMobOption(c: Country, id: string, on: boolean): string | null {
  const o = MOB_OPTIONS[id]; if (!o) return 'Unknown option';
  const cur = new Set(mobOptions(c));
  if (on) { if (o.tech && !c.techs.includes(o.tech)) return 'Cần công nghệ'; if (cur.has(id)) return 'Already on'; cur.add(id); }
  else if (!cur.delete(id)) return 'Not on';
  if (cur.size) c.mobOptions = [...cur].sort(); else delete c.mobOptions;
  return null;
}
