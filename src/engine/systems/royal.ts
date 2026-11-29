// ROYAL-01: royal prerogatives (V3 reference: a monarch's personal powers beside ordinary decrees, e.g. the Russian
// emperor's prerogatives; original list, effects, numbers and wording).
//
// A monarchy's ruler may invoke a prerogative country-wide. Each one has a benefit and a cost, takes authority while
// in force, lasts at most `duration` months and then rests for `cooldown` months. "Ceremonial" prerogatives are open
// to every monarchy; the others need an autocratic power structure. All lapse when the ruler changes (a new reign).
// Effects reach the simulation through `Country.royalMods`, read by `mod()` (mods.ts), recomputed monthly and on each
// command. Player only (the AI never invokes them). Deterministic, no RNG.
import type { Country, GameState } from '../types';
import { log } from '../core';

export interface PrerogativeDef { vi: string; en: string; desc: string; cost: number; autocratic: boolean; mods: Record<string, number> }
export interface Prerogative { id: string; since: number; until: number; ruler: string }

export const ROYAL = { duration: 60, cooldown: 60, maxActive: 2 } as const;

export const PREROGATIVES: Record<string, PrerogativeDef> = {
  royal_tour: { vi: 'Tuần du thiên hạ', en: 'Royal tour', desc: 'Chính danh +6; thu thuế −2% vì chi phí nghi lễ.', cost: 30, autocratic: false, mods: { legitimacy: 6, tax: -0.02 } },
  royal_patronage: { vi: 'Bảo trợ học thuật', en: 'Royal patronage of learning', desc: 'Tiếp thu công nghệ +10%, biết chữ tăng nhanh hơn 10%; giáo sĩ −2 tán thành.', cost: 40, autocratic: false, mods: { research: 0.1, literacy: 0.1, ig_clergy: -2 } },
  amnesty: { vi: 'Đại xá', en: 'General amnesty', desc: 'Cấp tiến −2 điểm %; cảnh sát kém hiệu quả 10%, quân đội −2 tán thành.', cost: 40, autocratic: false, mods: { radicalism: -0.02, police: -0.1, ig_armed_forces: -2 } },
  crown_levy: { vi: 'Thuế hoàng gia', en: 'Crown levy', desc: 'Thu thuế +6%; cấp tiến +1,5 điểm %, nông dân −2 tán thành.', cost: 50, autocratic: true, mods: { tax: 0.06, radicalism: 0.015, ig_rural_folk: -2 } },
  reform_edict: { vi: 'Chiếu cải cách', en: 'Reform edict', desc: 'Tiến độ cải cách luật +30%; địa chủ −3 tán thành, chính danh −3.', cost: 60, autocratic: true, mods: { reform: 0.3, ig_landowners: -3, legitimacy: -3 } },
  imperial_guard: { vi: 'Thân binh hoàng gia', en: 'Imperial guard', desc: 'Chất lượng quân +8%, cảnh sát +10%; trí thức −2 tán thành, cấp tiến +1 điểm %.', cost: 50, autocratic: true, mods: { army: 0.08, police: 0.1, ig_intelligentsia: -2, radicalism: 0.01 } },
};

export const isMonarchy = (c: Country) => c.laws.governance === 'monarchy';
export const prerogatives = (c: Country): Prerogative[] => c.prerogatives ?? [];
export const prerogativeAuthority = (c: Country) => prerogatives(c).reduce((s, p) => s + (PREROGATIVES[p.id]?.cost ?? 0), 0);

/** Why the ruler may not invoke this prerogative now, or null. */
export function prerogativeBlock(st: GameState, c: Country, id: string, authorityFree: number): string | null {
  const def = PREROGATIVES[id]; if (!def) return 'Unknown prerogative';
  if (!isMonarchy(c)) return 'Chỉ nước quân chủ';
  if (def.autocratic && c.laws.power !== 'autocracy') return 'Cần chế độ chuyên chế';
  if (prerogatives(c).some((p) => p.id === id)) return 'Đang có hiệu lực';
  if (prerogatives(c).length >= ROYAL.maxActive) return `Tối đa ${ROYAL.maxActive} đặc quyền cùng lúc`;
  const rest = c.prerogativeRest?.[id]; if (rest !== undefined && st.tick < rest) return `Đang nghỉ đến ${restDate(rest)}`;
  if (authorityFree < def.cost) return 'Không đủ thẩm quyền';
  return null;
}
const restDate = (tick: number) => `${(tick % 12) + 1}/${1836 + Math.floor(tick / 12)}`;

export function invokePrerogative(st: GameState, c: Country, id: string, authorityFree: number): string | null {
  const why = prerogativeBlock(st, c, id, authorityFree); if (why) return why;
  const def = PREROGATIVES[id];
  c.prerogatives = [...prerogatives(c), { id, since: st.tick, until: st.tick + ROYAL.duration, ruler: c.leader?.name ?? '' }];
  refreshRoyalMods(c);
  log(st, { type: 'politics', text: `${c.name}: the ruler invokes the ${def.en.toLowerCase()}.`, textVi: `${c.nameVi}: quân vương ban ${def.vi.toLowerCase()}.`, actors: [c.id] });
  return null;
}
/** End a prerogative early (it still rests for the full cooldown). */
export function endPrerogative(st: GameState, c: Country, id: string): boolean {
  const rs = prerogatives(c); if (!rs.some((p) => p.id === id)) return false;
  lapse(st, c, (p) => p.id === id); return true;
}

function lapse(st: GameState, c: Country, drop: (p: Prerogative) => boolean): void {
  const keep: Prerogative[] = [];
  for (const p of prerogatives(c)) {
    if (drop(p)) (c.prerogativeRest ??= {})[p.id] = st.tick + ROYAL.cooldown; else keep.push(p);
  }
  if (keep.length) c.prerogatives = keep; else delete c.prerogatives;
  refreshRoyalMods(c);
}

export function refreshRoyalMods(c: Country): void {
  const m: Record<string, number> = {};
  for (const p of prerogatives(c)) for (const [k, v] of Object.entries(PREROGATIVES[p.id]?.mods ?? {})) m[k] = (m[k] ?? 0) + v;
  if (Object.keys(m).length) c.royalMods = m; else delete c.royalMods;
}

/** Monthly: prerogatives end on expiry, a new reign, losing monarchy/autocracy, or when authority runs short. */
export function royalMonth(st: GameState, authorityFree: (c: Country) => number): void {
  for (const c of Object.values(st.countries)) {
    if (c.prerogativeRest) { for (const [k, t] of Object.entries(c.prerogativeRest)) if (st.tick >= t) delete c.prerogativeRest[k]; if (!Object.keys(c.prerogativeRest).length) delete c.prerogativeRest; }
    if (!c.prerogatives && !c.royalMods) continue;
    if (!c.alive) { delete c.prerogatives; delete c.royalMods; continue; }
    lapse(st, c, (p) => !PREROGATIVES[p.id] || st.tick >= p.until || !isMonarchy(c) || (PREROGATIVES[p.id].autocratic && c.laws.power !== 'autocracy') || p.ruler !== (c.leader?.name ?? ''));
    while (c.prerogatives?.length && authorityFree(c) < 0) { const last = c.prerogatives[c.prerogatives.length - 1]; lapse(st, c, (p) => p === last); }
  }
}
