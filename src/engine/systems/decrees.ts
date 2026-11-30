// AUTH-01: authority and decrees (V3 reference: a government's authority, set by its power structure and
// bureaucracy, pays for decrees issued on individual states — road maintenance, encouraging industry, emergency
// relief, violent suppression...; original rules, numbers and wording).
//
// Only the player issues decrees (the AI never does), so Historical Mode AI and seeded campaigns are unchanged.
// Effects are read through `decreeFactor(st, region, key)` by the economy, politics and population systems.
// Deterministic, no RNG.
import { TOOL_REQ, toolOk } from '../unlocks';
import type { Country, GameState, Region } from '../types';
import { clamp, log } from '../core';
import { consumptionTaxAuthority } from './consumptionTax';
import { invitedAuthority } from './politicalMovements';
import { colonyAuthority } from './colonization';
import { tradeRouteAuthority } from './tradeRoutes';
import { prerogativeAuthority } from './royal';

export interface DecreeDef { vi: string; en: string; desc: string; cost: number; effects: Partial<Record<DecreeKey, number>> }
export type DecreeKey = 'infra' | 'factory' | 'farm' | 'extraction' | 'radical' | 'sol' | 'literacy';
export interface Decree { id: string; region: string; since: number }

/** Decrees: authority cost while active and their regional effects (multipliers as +share; radical/sol additive). */
export const DECREES: Record<string, DecreeDef> = {
  road_maintenance: { vi: 'Bảo trì đường bộ', en: 'Road maintenance', desc: 'Hạ tầng của vùng +15% (sản lượng mọi ngành).', cost: 40, effects: { infra: 0.15 } },
  encourage_manufacturing: { vi: 'Khuyến khích sản xuất', en: 'Encourage manufacturing', desc: 'Sản lượng nhà máy trong vùng +12%.', cost: 50, effects: { factory: 0.12 } },
  encourage_agriculture: { vi: 'Khuyến khích nông nghiệp', en: 'Encourage agriculture', desc: 'Sản lượng nông trại và đồn điền +12%.', cost: 50, effects: { farm: 0.12 } },
  encourage_resources: { vi: 'Khuyến khích khai thác', en: 'Encourage resource extraction', desc: 'Sản lượng mỏ và khai thác gỗ +12%.', cost: 50, effects: { extraction: 0.12 } },
  emergency_relief: { vi: 'Cứu trợ khẩn cấp', en: 'Emergency relief', desc: 'Mức sống +8% (thang 0–1) và cấp tiến −2 điểm %.', cost: 40, effects: { sol: 0.08, radical: -0.02 } },
  violent_suppression: { vi: 'Đàn áp bạo lực', en: 'Violent suppression', desc: 'Cấp tiến trong vùng giảm mạnh (−6 điểm %), nhưng mức sống −5%.', cost: 60, effects: { radical: -0.06, sol: -0.05 } },
  social_mobility: { vi: 'Thúc đẩy di động xã hội', en: 'Promote social mobility', desc: 'Tốc độ tăng biết chữ trong vùng +25%.', cost: 40, effects: { literacy: 0.25 } },
};

/** Authority capacity by power structure (points); plus legitimacy above 50 and an administrative budget bonus. */
const AUTH_BASE: Record<string, number> = { autocracy: 180, theocracy: 170, one_party_state: 190, oligarchy: 150, census_suffrage: 130, universal_male_suffrage: 120, universal_suffrage: 110 };
export function authorityCapacity(c: Country): number {
  return Math.round((AUTH_BASE[c.laws.power] ?? 140) + Math.max(0, c.legitimacy - 50) * 1.2 + c.budget.admin * 200);
}
export const authorityUsed = (c: Country) => (c.decrees ?? []).reduce((s, d) => s + (DECREES[d.id]?.cost ?? 0), 0) + consumptionTaxAuthority(c) + invitedAuthority(c) + colonyAuthority(c) + tradeRouteAuthority(c) + prerogativeAuthority(c); // TAX-01, AGIT-01, COLONY-01, TRADE-01, ROYAL-01
export const authorityFree = (c: Country) => authorityCapacity(c) - authorityUsed(c);

/** Summed effect of the decrees active on a region (0 without decrees). */
export function decreeFactor(st: GameState, r: Region, key: DecreeKey): number {
  const ds = st.countries[r.owner]?.decrees; if (!ds) return 0;
  let v = 0; for (const d of ds) if (d.region === r.id) v += DECREES[d.id]?.effects[key] ?? 0;
  return v;
}

/** Player command: issue a decree on one of the country's regions (one of each kind per region). */
export function issueDecree(st: GameState, c: Country, id: string, region: string): string | null {
  const def = DECREES[id]; if (!def) return 'Unknown decree';
  if (!toolOk(st, c, `decree:${id}`)) return TOOL_REQ[`decree:${id}`]?.vi ?? 'Locked'; // UNLOCK-01
  const r = st.regions.find((x) => x.id === region);
  if (!r || r.owner !== c.id) return 'Not a region of this country';
  if ((c.decrees ?? []).some((d) => d.id === id && d.region === region)) return 'Already in force here';
  if (authorityFree(c) < def.cost) return 'Not enough authority';
  (c.decrees ??= []).push({ id, region, since: st.tick });
  log(st, { type: 'politics', text: `${c.name} decrees ${def.en.toLowerCase()} in ${region}.`, textVi: `${c.nameVi} ban sắc lệnh ${def.vi.toLowerCase()} tại ${region}.`, actors: [c.id] });
  return null;
}
export function revokeDecree(c: Country, id: string, region: string): boolean {
  const n = (c.decrees ?? []).length;
  c.decrees = (c.decrees ?? []).filter((d) => !(d.id === id && d.region === region));
  if (!c.decrees.length) delete c.decrees;
  return (c.decrees?.length ?? 0) !== n;
}

/** Monthly: decrees lapse on regions the country lost; when authority falls short, the newest lapse first. */
export function decreesMonth(st: GameState): void {
  for (const c of Object.values(st.countries)) {
    if (!c.decrees) continue;
    if (!c.alive) { delete c.decrees; continue; }
    c.decrees = c.decrees.filter((d) => st.regions.find((r) => r.id === d.region)?.owner === c.id && DECREES[d.id]);
    while (c.decrees.length && authorityFree(c) < 0) c.decrees.pop();
    if (!c.decrees.length) delete c.decrees;
  }
}
export const clampSol = (x: number) => clamp(x, 0, 1);


/** UI-STATEPICK-01: the player's states that can still take decree `id` (not already under it), most populous first. */
export function eligibleRegions(st: GameState, id: string) {
  const c = st.countries[st.player ?? ''];
  if (!c) return [];
  return st.regions.filter((r) => r.owner === c.id && !(c.decrees ?? []).some((d) => d.id === id && d.region === r.id)).sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id));
}
