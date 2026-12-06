// RULER-01: ruler traits (V3 reference: a ruler has personality traits that colour the country's politics, such as a
// reformer, a pious or an imperious ruler). Original trait set and numbers.
// A generated ruler (not a recorded historical person) has one or two traits derived from a hash of their name and
// accession (and country), so nothing extra is saved and no draws are made from the simulation RNG. Recorded historical office-holders
// get no invented traits: the project does not attribute a personality to real people without a source.
// Effects go through the modifier system (Country.rulerMods → mods.ts) plus two direct hooks: decree authority
// (decrees.ts) and the AI's appetite for war (ai.ts).
import type { Country, GameState } from '../types';
import type { ModKey } from '../mods';
import { hash } from './commanders';

export type RulerTrait = 'reformer' | 'pious' | 'charismatic' | 'imperious' | 'cautious' | 'ambitious' | 'corrupt' | 'able_administrator' | 'militarist' | 'populist';

export const RULER_TRAITS: Record<RulerTrait, { vi: string; note: string; mods?: Partial<Record<ModKey, number>>; authority?: number; aggression?: number }> = {
  reformer: { vi: 'Nhà cải cách', note: 'Tiến độ cải cách +0,02/tháng; trí thức +1, địa chủ −1.', mods: { reform: 0.02, ig_intelligentsia: 1, ig_landowners: -1 } },
  pious: { vi: 'Sùng đạo', note: 'Giáo sĩ +2, trí thức −1.', mods: { clergy: 2, ig_intelligentsia: -1 } },
  charismatic: { vi: 'Có sức hút', note: 'Chính danh +5.', mods: { legitimacy: 5 } },
  imperious: { vi: 'Độc đoán', note: 'Quyền lực +25; chính danh −2.', mods: { legitimacy: -2 }, authority: 25 },
  cautious: { vi: 'Thận trọng', note: 'AI ít muốn gây chiến hơn.', aggression: -0.15 },
  ambitious: { vi: 'Tham vọng', note: 'AI muốn gây chiến hơn; quân đội +2.', mods: { ig_armed_forces: 2 }, aggression: 0.15 },
  corrupt: { vi: 'Tham nhũng', note: 'Hiệu quả thu thuế −5%.', mods: { tax: -0.05 } },
  able_administrator: { vi: 'Giỏi hành chính', note: 'Hiệu quả thu thuế +5%.', mods: { tax: 0.05 } },
  militarist: { vi: 'Quân phiệt', note: 'Sức mạnh lục quân +5%; quân đội +2, trí thức −1.', mods: { army: 0.05, ig_armed_forces: 2, ig_intelligentsia: -1 } },
  populist: { vi: 'Dân túy', note: 'Nông dân +1, công đoàn +1; địa chủ −1, nhà công nghiệp −1.', mods: { ig_rural_folk: 1, ig_trade_unions: 1, ig_landowners: -1, ig_industrialists: -1 } },
};
export const RULER_TRAIT_IDS = Object.keys(RULER_TRAITS) as RulerTrait[];
/** Pairs that exclude each other. */
const OPPOSED: [RulerTrait, RulerTrait][] = [['cautious', 'ambitious'], ['corrupt', 'able_administrator'], ['reformer', 'imperious']];
const opposed = (a: RulerTrait, b: RulerTrait) => OPPOSED.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** Avalanche mix (similar names otherwise share the low bits of the string hash). */
function mix(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** The traits of the country's present ruler (none for a recorded historical person). */
export function rulerTraits(c: Country | undefined): RulerTrait[] {
  const l = c?.leader;
  if (!l || l.historical) return [];
  const h = mix(hash(`${c!.id}|${l.name}|${l.since}|ruler`));
  const first = RULER_TRAIT_IDS[h % RULER_TRAIT_IDS.length];
  if ((h >>> 8) % 3 !== 0) return [first];
  const rest = RULER_TRAIT_IDS.filter((t) => t !== first && !opposed(t, first));
  return [first, rest[(h >>> 12) % rest.length]];
}

export const rulerAuthority = (c: Country) => rulerTraits(c).reduce((s, t) => s + (RULER_TRAITS[t].authority ?? 0), 0);
export const rulerAggression = (c: Country) => rulerTraits(c).reduce((s, t) => s + (RULER_TRAITS[t].aggression ?? 0), 0);

/** Monthly: the ruler's modifier contributions (Country.rulerMods). */
export function rulersMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    const out: Record<string, number> = {};
    if (c.alive) for (const t of rulerTraits(c)) for (const [k, v] of Object.entries(RULER_TRAITS[t].mods ?? {})) out[k] = (out[k] ?? 0) + v;
    if (Object.keys(out).length) c.rulerMods = out; else delete c.rulerMods;
  }
}
